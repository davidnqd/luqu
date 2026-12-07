// liqe's parse tree. query-facets' rewrite and sliders depend on its shape, which is why liqe stays pinned;
// this walk is the one place that knows how its nodes nest.

/**
 * Calls `visit(node, { parent, depth })` for every node of a liqe tree, depth first and left to
 * right. `depth` counts the parentheses around the node.
 */
export function walk(node, visit, parent = null, depth = 0) {
  if (!node) return;
  visit(node, { parent, depth });
  if (node.type === "LogicalExpression") {
    walk(node.left, visit, node, depth);
    walk(node.right, visit, node, depth);
  } else if (node.type === "ParenthesizedExpression") walk(node.expression, visit, node, depth + 1);
  else if (node.type === "UnaryOperator") walk(node.operand, visit, node, depth);
}

/** A `sort:` term: any term on the reserved field `sort`, whatever its operator. It is never a
 *  filter: `compile` reads it as the sort and evaluates the query without it. */
export const isSortTerm = (node) => node?.type === "Tag" && node.field?.type === "Field" && node.field?.name === "sort";

/** The tree without its `sort:` terms, as if they were never written: an AND or OR keeps its other
 *  side, and a NOT or group with nothing left goes too. Nodes are copied, never changed. */
export function withoutSortTerms(node) {
  const pruned = prune(node);
  return pruned ?? { type: "EmptyExpression", location: { start: 0, end: 0 } };
}

function prune(node) {
  if (!node || isSortTerm(node)) return null;
  if (node.type === "LogicalExpression") {
    const left = prune(node.left);
    const right = prune(node.right);
    if (!left || !right) return left ?? right;
    return left === node.left && right === node.right ? node : { ...node, left, right };
  }
  if (node.type === "ParenthesizedExpression") {
    const expression = prune(node.expression);
    return !expression ? null : expression === node.expression ? node : { ...node, expression };
  }
  if (node.type === "UnaryOperator") {
    const operand = prune(node.operand);
    return !operand ? null : operand === node.operand ? node : { ...node, operand };
  }
  return node;
}

/** The terms (Tags) the whole query requires: reached from the root through AND, written or implied,
 *  and parentheses only; never under an OR or a NOT. */
export function requiredTags(node, out = []) {
  if (!node) return out;
  if (node.type === "Tag") out.push(node);
  else if (node.type === "ParenthesizedExpression") requiredTags(node.expression, out);
  else if (node.type === "LogicalExpression" && node.operator?.operator === "AND") {
    requiredTags(node.left, out);
    requiredTags(node.right, out);
  }
  return out;
}
