import { useState } from "react";
import { FiCrosshair } from "react-icons/fi";

import Button from "../ui/Button";
import Select from "../ui/Select";
import { START_LOCATIONS } from "../../data/tripOptions";
import { describeStart, isGeo, isInNepal, nearestDestination, parseGeo, toGeo } from "../../utils/startLocation";
import useT from "../../hooks/useT";

const MAIN_CITIES = START_LOCATIONS.map((item) => item.value);

/**
 * Where the trip starts: any listed place, or the traveller's own position.
 * "Use my current location" asks the browser for the position (only when the
 * button is pressed). Nothing leaves the device except the trip request, which
 * carries the position rounded to about 10 m.
 *
 * Props: value, onChange(value), error, destinations (the catalog list)
 */
export default function StartLocationField({ value, onChange, error, destinations }) {
  const { t } = useT();
  const [status, setStatus] = useState({ busy: false, message: "" });
  const geo = parseGeo(value);

  const names = [
    ...MAIN_CITIES,
    ...destinations
      .map((item) => item.name)
      .filter((name) => !MAIN_CITIES.includes(name))
      .sort((a, b) => a.localeCompare(b)),
  ];
  const options = [
    ...(geo ? [{ value, label: describeStart(value, destinations) }] : []),
    ...names.map((name) => ({ value: name, label: name })),
  ];

  const locate = () => {
    if (!navigator.geolocation) {
      setStatus({ busy: false, message: "Your browser cannot share a location. Choose a place from the list." });
      return;
    }

    setStatus({ busy: true, message: "" });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const position = { latitude: coords.latitude, longitude: coords.longitude };
        if (!isInNepal(position)) {
          setStatus({
            busy: false,
            message: "You seem to be outside Nepal. Choose the place where you will enter Nepal, such as Kathmandu.",
          });
          return;
        }
        setStatus({ busy: false, message: "" });
        onChange(toGeo(position));
      },
      (failure) => {
        const message =
          failure.code === 1
            ? "Location access was blocked. Allow it in your browser, or choose a place from the list."
            : "We could not find your location. Choose a place from the list.";
        setStatus({ busy: false, message });
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 5 * 60_000 }
    );
  };

  const near = geo ? nearestDestination(destinations, geo) : null;

  return (
    <div className="start-field">
      <Select
        label={t("Starting location")}
        name="startingLocation"
        required
        placeholder={t("Select where you start")}
        options={options}
        hint={t("Where your trip begins and ends. Any place in the list, or your current location.")}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        error={error}
      />

      <div className="start-field__locate">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<FiCrosshair />}
          onClick={locate}
          loading={status.busy}
        >
          {isGeo(value) ? "Update my location" : "Use my current location"}
        </Button>
        {geo && near && (
          <p className="start-field__note" role="status">
            Starting from your location, about {Math.round(near.km)} km from {near.destination.name}. The travel from
            there is added to your cost estimate.
          </p>
        )}
        {status.message && (
          <p className="start-field__note start-field__note--warn" role="alert">
            {status.message}
          </p>
        )}
      </div>
    </div>
  );
}
