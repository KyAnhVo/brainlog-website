-- Physical details: add volume and display units, and make every part optional
-- (requirements/Physical details.md). weight_kg and *_cm stay in kg and cm; the unit columns
-- only say how to show them. Existing rows were entered in kg and cm, hence the defaults.
ALTER TABLE trackings
    ADD COLUMN volume_cbm  double precision,
    ADD COLUMN weight_unit text NOT NULL DEFAULT 'kg' CHECK (weight_unit IN ('kg', 'mt')),
    ADD COLUMN length_unit text NOT NULL DEFAULT 'cm' CHECK (length_unit IN ('cm', 'm')),
    -- 001's unnamed checks: weight + dimensions all or nothing; pieces only with a weight.
    DROP CONSTRAINT trackings_check,
    DROP CONSTRAINT trackings_check1,
    ADD CONSTRAINT trackings_dimensions_all_or_none
        CHECK ((length_cm IS NULL) = (width_cm IS NULL) AND (length_cm IS NULL) = (height_cm IS NULL));
