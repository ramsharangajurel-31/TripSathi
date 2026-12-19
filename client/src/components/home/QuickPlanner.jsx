import { useState } from "react";
import { Link } from "react-router-dom";
import { FiSearch, FiSliders } from "react-icons/fi";

import Button from "../ui/Button";
import Input from "../ui/Input";
import Select from "../ui/Select";
import { INTERESTS } from "../../data/destinations";
import { BUDGET_LEVELS, readPlannerForm } from "../../utils/budgetMatch";
import useT from "../../hooks/useT";

const START = { days: "4", travelers: "2", budget: "40000", level: "standard", interest: "" };

const INTEREST_OPTIONS = [
  { value: "", label: "Any interest" },
  ...INTERESTS.map((item) => ({ value: item.id, label: item.label })),
];

/**
 * Quick planner: days, travellers, total budget, budget level and an optional
 * interest. It does not call the server: the home page filters the destination
 * list it already has. The full planner then builds the real itinerary.
 *
 * Props
 *  onSearch  function(values): called with whole numbers once the form is valid
 */
export default function QuickPlanner({ onSearch }) {
  const { t } = useT();
  const [form, setForm] = useState(START);
  const [errors, setErrors] = useState({});

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const { values, errors: found } = readPlannerForm(form);
    setErrors(found);
    if (Object.keys(found).length === 0) onSearch(values);
  };

  return (
    <form className="trip-search" onSubmit={handleSubmit} noValidate aria-labelledby="quick-planner-title">
      <h2 id="quick-planner-title" className="trip-search__title">
        <FiSliders aria-hidden="true" />{t("Where can my budget take me?")}</h2>
      <p className="trip-search__subtitle">{t("Three answers, and you see the places that fit. No sign-up.")}</p>

      <div className="form-row form-row--three">
        <Input label={t("Days")} name="days" type="number" inputMode="numeric" min="1" max="30" value={form.days} onChange={handleChange} error={errors.days} />
        <Input label={t("People")} name="travelers" type="number" inputMode="numeric" min="1" max="20" value={form.travelers} onChange={handleChange} error={errors.travelers} />
        <Input
          label={t("Budget (NPR)")}
          name="budget"
          type="number"
          inputMode="numeric"
          min="1000"
          step="1000"
          value={form.budget}
          onChange={handleChange}
          error={errors.budget}
        />
      </div>

      <details className="quick-more">
        <summary>{t("More options")}</summary>
        <div className="form-row">
          <Select label={t("Budget level")} name="level" options={BUDGET_LEVELS} value={form.level} onChange={handleChange} />
          <Select label={t("Interest")} name="interest" options={INTEREST_OPTIONS} value={form.interest} onChange={handleChange} />
        </div>
      </details>

      <Button type="submit" variant="accent" size="lg" block leftIcon={<FiSearch />}>{t("Show matching places")}</Button>

      <p className="trip-search__note">{t("Budget is for the whole group. Or")}{" "}<Link to="/plan">{t("plan a full trip with dates")}</Link>.
      </p>
    </form>
  );
}
