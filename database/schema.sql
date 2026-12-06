CREATE TABLE IF NOT EXISTS rides (
  id SERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  passenger_name VARCHAR(120) NOT NULL,
  passenger_phone VARCHAR(30) NOT NULL,
  recipient_name VARCHAR(120),
  modality VARCHAR(40) NOT NULL,
  trip_type VARCHAR(40),
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  additional_stop TEXT,
  scheduled_for VARCHAR(60),
  distance_km NUMERIC(10, 2) NOT NULL DEFAULT 0,
  duration_min INTEGER NOT NULL DEFAULT 0,
  estimated_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'pendente'
);

CREATE INDEX IF NOT EXISTS idx_rides_created_at ON rides (created_at DESC);
