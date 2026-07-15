-- Generated SQL schema from db.dbml
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email VARCHAR,
  phone_number VARCHAR,
  auth_provider VARCHAR,
  email_verified BOOLEAN,
  is_active BOOLEAN,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  last_login_at TIMESTAMP
);

CREATE TABLE user_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name VARCHAR,
  dob DATE,
  gender_id INTEGER,
  city VARCHAR,
  state VARCHAR,
  country VARCHAR,
  latitude DECIMAL,
  longitude DECIMAL,
  anonymous_username VARCHAR,
  avatar_id INTEGER,
  bio TEXT,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(gender_id) REFERENCES genders(id),
  FOREIGN KEY(avatar_id) REFERENCES avatars(id)
);

CREATE TABLE onboarding_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  current_step INTEGER,
  last_completed_step INTEGER,
  completed BOOLEAN,
  completed_at TIMESTAMP,
  updated_at TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE genders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE relationship_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR,
  description TEXT,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE interest_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR,
  icon VARCHAR,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE interests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER,
  name VARCHAR,
  description TEXT,
  icon VARCHAR,
  popularity_score INTEGER,
  display_order INTEGER,
  is_active BOOLEAN,
  FOREIGN KEY(category_id) REFERENCES interest_categories(id)
);

CREATE TABLE user_interests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  interest_id INTEGER,
  weight INTEGER,
  created_at TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(interest_id) REFERENCES interests(id)
);

CREATE TABLE hobbies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR,
  icon VARCHAR,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE user_hobbies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  hobby_id INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(hobby_id) REFERENCES hobbies(id)
);

CREATE TABLE values_master (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR,
  description TEXT,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE user_values (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  value_id INTEGER,
  importance_score INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(value_id) REFERENCES values_master(id)
);

CREATE TABLE personality_traits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR,
  left_label VARCHAR,
  right_label VARCHAR,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE user_personality_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  trait_id INTEGER,
  score INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(trait_id) REFERENCES personality_traits(id)
);

CREATE TABLE communication_styles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR,
  description TEXT,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE user_communication_styles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  communication_style_id INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(communication_style_id) REFERENCES communication_styles(id)
);

CREATE TABLE lifestyle_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question VARCHAR,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE lifestyle_options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER,
  option_text VARCHAR,
  score INTEGER,
  display_order INTEGER,
  FOREIGN KEY(question_id) REFERENCES lifestyle_questions(id)
);

CREATE TABLE user_lifestyle_responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  question_id INTEGER,
  option_id INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(question_id) REFERENCES lifestyle_questions(id),
  FOREIGN KEY(option_id) REFERENCES lifestyle_options(id)
);

CREATE TABLE green_flags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE user_green_flags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  green_flag_id INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(green_flag_id) REFERENCES green_flags(id)
);

CREATE TABLE deal_breakers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE user_deal_breakers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  deal_breaker_id INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(deal_breaker_id) REFERENCES deal_breakers(id)
);

CREATE TABLE profile_prompts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prompt_text TEXT,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE user_prompt_answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  prompt_id INTEGER,
  answer TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(prompt_id) REFERENCES profile_prompts(id)
);

CREATE TABLE user_match_preferences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  min_age INTEGER,
  max_age INTEGER,
  distance_km INTEGER,
  relationship_goal_id INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(relationship_goal_id) REFERENCES relationship_goals(id)
);

CREATE TABLE user_preferred_genders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  gender_id INTEGER,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(gender_id) REFERENCES genders(id)
);

CREATE TABLE avatars (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR,
  image_url VARCHAR,
  display_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE onboarding_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title VARCHAR,
  description TEXT,
  step_order INTEGER,
  is_active BOOLEAN
);

CREATE TABLE onboarding_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  step_id INTEGER,
  question_type VARCHAR,
  question_text TEXT,
  selection_limit INTEGER,
  required BOOLEAN,
  display_order INTEGER,
  FOREIGN KEY(step_id) REFERENCES onboarding_steps(id)
);

CREATE TABLE question_options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER,
  label VARCHAR,
  value VARCHAR,
  weight INTEGER,
  display_order INTEGER,
  FOREIGN KEY(question_id) REFERENCES onboarding_questions(id)
);

CREATE TABLE user_answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  question_id INTEGER,
  option_id INTEGER,
  text_answer TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(question_id) REFERENCES onboarding_questions(id),
  FOREIGN KEY(option_id) REFERENCES question_options(id)
);

CREATE TABLE user_matching_vectors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  interest_vector TEXT,
  personality_vector TEXT,
  lifestyle_vector TEXT,
  values_vector TEXT,
  communication_vector TEXT,
  overall_vector TEXT,
  updated_at TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id)
);
