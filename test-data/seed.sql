-- Known test data for Playwright runs. Applied once, after the migrations, to a brand-new
-- per-run database, so it uses plain INSERTs and needs no conflict handling.

INSERT INTO players (id, balance) VALUES
  ('00000000-0000-4000-8000-000000000001', 100.00);

INSERT INTO technicians (id, name, login_email, phone, service_area, active) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'Test Technician One', 'tech.one@example.test', '555-0101', 'North', true),
  ('00000000-0000-4000-8000-0000000000a2', 'Test Technician Two', 'tech.two@example.test', '555-0102', 'South', true);

INSERT INTO technician_working_hours (technician_id, weekday, start_time, end_time) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 1, '08:00', '17:00'),
  ('00000000-0000-4000-8000-0000000000a2', 2, '08:00', '17:00');
