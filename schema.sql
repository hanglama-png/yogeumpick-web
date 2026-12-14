-- 요금제픽(mvnopick.com) Cloudflare D1 스키마 v8
CREATE TABLE IF NOT EXISTS visit_stats (
  visit_date TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS price_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id TEXT NOT NULL,
  plan_name TEXT,
  carrier_name TEXT,
  reason TEXT NOT NULL,
  detail TEXT,
  reported_at TEXT NOT NULL,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_reports_plan ON price_reports(plan_id);

CREATE TABLE IF NOT EXISTS user_lines (
  user_sub TEXT PRIMARY KEY,
  email TEXT,
  lines_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alert_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  plan_id TEXT,
  plan_name TEXT NOT NULL,
  carrier_name TEXT,
  end_date TEXT NOT NULL,
  notify_days_before INTEGER NOT NULL DEFAULT 7,
  sent_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(email, plan_name, end_date)
);
CREATE INDEX IF NOT EXISTS idx_alerts_end_date ON alert_subscriptions(end_date, sent_at);
