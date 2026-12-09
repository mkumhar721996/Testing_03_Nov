-- Tool-neutral: the project's migration tool is still an open decision.
-- Written by the Operator Back Office story; this story only reads it. No row, or a NULL side,
-- means no restriction.
CREATE TABLE IF NOT EXISTS bet_limits (
  min_bet numeric(10,2),
  max_bet numeric(10,2)
);
