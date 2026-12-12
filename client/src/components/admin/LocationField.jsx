import { Suspense, lazy } from "react";

import Input from "../ui/Input";

// The map library is large: it loads only when a form with a location opens.
const LocationPickerMap = lazy(() => import("./LocationPickerMap"));

const toPoint = (values) => {
  const latitude = Number(values.latitude);
  const longitude = Number(values.longitude);

  const filled = values.latitude.trim() !== "" && values.longitude.trim() !== "";
  const valid =
    filled &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= 26 &&
    latitude <= 31 &&
    longitude >= 80 &&
    longitude <= 89;

  return valid ? { latitude, longitude } : null;
};

/**
 * The optional "Location on the map" part of a form: a latitude and a
 * longitude, and a map to click on. Typing and clicking stay in step.
 *
 * Props
 *  values    the form values (latitude and longitude as text)
 *  errors    the form errors
 *  onChange  the form's change handler (for typing)
 *  onPick    function(latitude, longitude): the map was clicked or the pin dragged
 *  focus     { latitude, longitude } where the map opens when no location is set
 *  intro     a line explaining what the location is used for
 */
export default function LocationField({ values, errors, onChange, onPick, focus, intro }) {
  return (
    <fieldset className="fieldset">
      <legend className="fieldset__legend">Location on the map</legend>
      <p className="wizard__section-text">{intro} Optional: click the map to place the pin, or type the numbers.</p>

      <Suspense fallback={<div className="trip-map trip-map--picker trip-map--loading" role="status">Loading map...</div>}>
        <LocationPickerMap point={toPoint(values)} focus={focus} onPick={onPick} />
      </Suspense>

      <div className="form-row">
        <Input
          label="Latitude"
          name="latitude"
          inputMode="decimal"
          maxLength={10}
          placeholder="e.g. 28.2096"
          value={values.latitude}
          onChange={onChange}
          error={errors.latitude}
          hint="Between 26 and 31 (north)."
        />
        <Input
          label="Longitude"
          name="longitude"
          inputMode="decimal"
          maxLength={10}
          placeholder="e.g. 83.9856"
          value={values.longitude}
          onChange={onChange}
          error={errors.longitude}
          hint="Between 80 and 89 (east)."
        />
      </div>
    </fieldset>
  );
}
