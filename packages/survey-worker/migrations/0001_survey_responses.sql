CREATE TABLE survey_responses (
  submission_id TEXT NOT NULL PRIMARY KEY,
  received_day TEXT NOT NULL,
  survey_version INTEGER NOT NULL,
  app_version TEXT NOT NULL,
  platform TEXT NOT NULL,
  locale TEXT NOT NULL,
  audience TEXT NOT NULL,
  answers TEXT NOT NULL,
  details TEXT NOT NULL,
  comment TEXT NOT NULL
);
