// Sliders are views of q: each owns one term (hypes:>=1, date:<=+60d, free_storage_gb:>=10) and
// offers a few stops for it. Moving a slider rewrites its term in q, which the text box shows whole;
// opening a link or typing sets the slider from q. The stops show words, q holds the value. Pure: no DOM.

import { setTerm, termValue } from "./terms.js";

/**
 * A stop of a slider: a word to show and the value it puts in q.
 *
 * @typedef {object} SliderStop
 * @property {string} label - the word the stop shows.
 * @property {*} value - the value the stop puts in q, or null for the valueless stop.
 */

/**
 * A slider: a term with named stops. It owns one term in q; moving the slider rewrites its term in
 * q, and opening a link or typing sets the slider from q.
 *
 * @typedef {object} Slider
 * @property {string} field - the property's name.
 * @property {string} operator - the operator without its colon.
 * @property {SliderStop[]} stops - the stops, in order.
 */

/** A stop or query value for comparison: the leading `+` of a relative date is notation, not substance. */
const plain = (value) => String(value).replace(/^\+/, "");

/**
 * The stop `q` puts `slider` on, or null when q holds no term for it or an unknown value. The
 * valueless stop means the term is absent, so it is never the stop q is on.
 *
 * @param {string} q - the query.
 * @param {Slider} slider - the slider.
 * @returns {?SliderStop} the stop q puts the slider on, or null.
 */
export function sliderStop(q, slider) {
  const value = termValue(q, slider);
  if (value === null) return null;
  return slider.stops.find((stop) => stop.value !== null && stop.value !== undefined && plain(stop.value) === plain(value)) ?? null;
}

/**
 * `q` with `slider` on `stop`: its term rewritten to the stop's value, or removed when the stop has
 * no value.
 *
 * @param {string} q - the query.
 * @param {Slider} slider - the slider.
 * @param {SliderStop} stop - the stop to put the slider on.
 * @returns {string} q with the slider's term set to the stop's value, or removed.
 */
export const setSlider = (q, slider, stop) => setTerm(q, slider, stop.value);
