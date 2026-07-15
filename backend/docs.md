INTEREST CATEGORIES
Fitness
Gym
Bodybuilding
Powerlifting
CrossFit
Running
Marathon Running
Cycling
Swimming
Yoga
Pilates
Calisthenics
Sports Training
Cricket
Football
Basketball
Tennis
Badminton
Hiking
Trekking
Martial Arts

Technology
Programming
Software Engineering
Web Development
Mobile Development
AI
Machine Learning
Data Science
Cybersecurity
Cloud Computing
Startups
Product Management
UI/UX Design
Tech News
Open Source
Robotics

Gaming
PC Gaming
Console Gaming
Mobile Gaming
Competitive Gaming
Esports
RPG Games
FPS Games
Strategy Games
Simulation Games
Indie Games
Minecraft
Valorant
Counter Strike
FIFA
PUBG
BGMI

Entertainment
Movies
TV Shows
Web Series
Anime
Manga
Cartoons
Documentaries
Stand Up Comedy
Podcasts
YouTube
Streaming
Celebrity News

Music
Bollywood
Pop
Hip Hop
Rap
EDM
Rock
Metal
Indie
Classical
Jazz
Blues
LoFi
K-Pop
Punjabi Music
Regional Music
Live Concerts
Singing
Playing Instruments

Books & Learning
Reading
Fiction
Non-Fiction
Self Improvement
Psychology
Philosophy
History
Business Books
Finance Books
Science Books
Fantasy Books
Mystery Books
Writing
Learning Languages

Travel
Domestic Travel
International Travel
Backpacking
Road Trips
Solo Travel
Luxury Travel
Budget Travel
Adventure Travel
Nature Trips
Beach Trips
Mountain Trips
Staycations

Food
Cooking
Baking
Street Food
Fine Dining
Cafe Hopping
Trying New Restaurants
Healthy Eating
Vegetarian Food
Vegan Food
Coffee
Tea
Desserts
Food Blogging

Creative Arts
Photography
Videography
Content Creation
Graphic Design
Drawing
Painting
Sketching
Digital Art
Animation
Creative Writing
Poetry
Filmmaking

Career & Ambition
Entrepreneurship
Startups
Investing
Personal Finance
Stock Market
Business
Leadership
Productivity
Networking
Career Growth
Side Hustles
Public Speaking

Lifestyle
Fashion
Grooming
Skincare
Interior Design
Home Decor
Minimalism
Sustainable Living
Luxury Lifestyle
Wellness
Meditation
Spirituality

Social Activities
Volunteering
Community Building
Social Events
Networking Events
Meetups
Clubbing
House Parties
Festivals
Concerts
Cultural Events

Outdoor Activities
Camping
Fishing
Boating
Surfing
Rock Climbing
Wildlife Exploration
Bird Watching
Stargazing
Gardening
Nature Walks

Pets & Animals
Dogs
Cats
Pet Parenting
Animal Welfare
Horse Riding
Exotic Pets

Relationship & Personal Growth
Dating
Relationships
Emotional Intelligence
Mental Wellness
Self Growth
Journaling
Therapy
Mindfulness
Communication Skills

Geek Culture
Marvel
DC
Star Wars
Harry Potter
Lord of the Rings
Sci-Fi
Fantasy
Comics
Board Games
Collectibles

Content Creation
Instagram
YouTube
Podcasting
Blogging
Streaming
Personal Branding
Influencer Marketing
Video Editing
Photography Content

Languages & Culture
Learning Languages
Cultural Exploration
Indian Culture
Japanese Culture
Korean Culture
European Culture
History
Mythology

Nightlife
Bars
Pubs
Cocktail Culture
Night Drives
Late Night Conversations
Live Music Venues
DJ Events
Dance Clubs

Random Fun Interests
Memes
Astrology
Zodiac Signs
Personality Tests
Trivia
Escape Rooms
Magic
Puzzles
Sudoku
Chess
For Whispr, think of the matching engine as three layers:
Layer 1: Eligibility Filtering
Before calculating compatibility, eliminate users that should never be shown.
Mandatory Filters
Gender Preference
Example:
User A
Gender: Male
Interested In: Female

User B
Gender: Female

Match Allowed


Age Preference
User A
18-28

User B
25

Pass


Distance
User A
Max Distance = 30km

User B
12km away

Pass


Relationship Goal
User A
Long Term

User B
Long Term

Pass


Example SQL
SELECT u.*
FROM users u
JOIN user_profiles up ON up.user_id = u.id
JOIN user_match_preferences ump ON ump.user_id = u.id
WHERE
up.gender_id IN (...)
AND age BETWEEN min_age AND max_age
AND distance <= preferred_distance
AND relationship_goal_id = ?


Layer 2: Compatibility Score
After filtering, calculate score.
Total = 100 points
Interests = 40 points
Most important signal.
Formula:
Jaccard Similarity

Common Interests
------------------
Total Unique Interests

Example:
User A

Gym
Travel
Anime
Programming
Startups

User B

Gym
Travel
Programming
Photography
Food

Common:
Gym
Travel
Programming

Score:
3 / 7 = 42.8%

Weighted:
42.8 × 40
=
17.1 points


Personality = 20 points
Questions:
Introvert ↔ Extrovert

Logical ↔ Emotional

Planner ↔ Spontaneous

Calm ↔ Energetic

Reserved ↔ Expressive

Store:
1-10

Example:
User A

8
4
7
5
6

User B

7
5
8
6
7

Formula:
1 - (distance / max_distance)

Average all dimensions.
Maximum:
20 points


Values = 15 points
Values:
Family
Career
Adventure
Freedom
Growth
Kindness
Faith
Health

User selects Top 5.
Formula:
Common Values
-------------
5

Example:
4 common values

4 / 5 = 80%

Weighted:
80 × 15
=
12 points


Lifestyle = 15 points
Compare:
Gym Frequency

Smoking

Drinking

Sleep Schedule

Work Style

Example:
Daily Gym

Never Smoke

Social Drink

vs
Daily Gym

Never Smoke

Never Drink

Very high score.
Weighted:
15 points


Communication Style = 10 points
Examples:
Quick Replies

Deep Conversations

Daily Communication

Formula:
Matching Preferences
---------------------
Total Preferences

Weighted:
10 points


Final Formula
Final Score =
Interest Score * 0.40
+
Personality Score * 0.20
+
Values Score * 0.15
+
Lifestyle Score * 0.15
+
Communication Score * 0.10

Example:
Interests       80%

Personality     70%

Values          90%

Lifestyle       60%

Communication   100%

Calculation:
(80 × .40)
+
(70 × .20)
+
(90 × .15)
+
(60 × .15)
+
(100 × .10)

=
78.5

Final Match:
79%


Match Buckets
Instead of showing exact percentages initially.
Show:
90-100
Exceptional Match

80-89
Strong Match

70-79
Great Match

60-69
Good Match

50-59
Potential Match

Below 50
Do Not Recommend

This feels more natural.

Daily Candidate Generation
Every user should get:
20-50 candidates

Process:
All Users
    ↓
Hard Filters
    ↓
Calculate Score
    ↓
Sort Descending
    ↓
Top 50
    ↓
Serve to User


Cold Start Solution
For new users with no behavior data:
Use:
Interests
+
Personality
+
Location
+
Values

Only.

Future Signals (Phase 2)
After chat launches:
Store:
messages_sent

messages_received

avg_conversation_length

reveal_requests_sent

reveal_requests_accepted

room_activity

active_days


Future Formula
Compatibility Score
+
Conversation Quality Score
+
Engagement Score
+
Behavior Similarity

This becomes much more accurate than onboarding alone.

Secret Sauce Ideas
Opposite Attraction Modifier
Not all traits should match.
Example:
Introvert + Extrovert

can score better than:
Introvert + Introvert

for some users.

Rare Interest Bonus
Example:
Chess
Astronomy
Philosophy

Shared rare interests:
+5 points


Intent Confidence
If someone wants:
Marriage

and another wants:
Casual

reduce score heavily.

Vibe Archetypes
Generate labels:
The Explorer

The Dreamer

The Builder

The Creator

The Thinker

The Adventurer

People love personality labels.


