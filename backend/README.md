# Whispr Backend 🎯

Anonymous Vibe-First Matchmaking Platform Backend

## Overview

Whispr is a production-ready backend for an anonymous vibe-first matchmaking platform. It uses weighted compatibility scoring to match users based on interests, personality traits, values, lifestyle, and communication styles.

## Tech Stack

- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js
- **Database**: PostgreSQL with Prisma ORM
- **Real-time**: Socket.IO
- **Authentication**: JWT
- **Caching**: Redis (optional)
- **Container**: Docker & Docker Compose

## Features

✅ **User Authentication**
- Email/Password signup and login
- Phone number verification
- Google OAuth
- Apple OAuth
- JWT token management

✅ **Onboarding System**
- Progressive multi-step onboarding
- Save progress and resume later
- Validation at each step
- Onboarding completion tracking

✅ **User Presence & Availability**
- Real-time presence tracking
- Heartbeat-based online status
- Available/unavailable states
- Last seen tracking

✅ **Matchmaking Queue**
- Join/leave matching queue
- Real-time queue status
- Duplicate prevention
- Onboarding completion requirement

✅ **Intelligent Matching Engine**
- Hard filters (age, distance, gender, relationship goals)
- Weighted compatibility scoring:
  - Interests: 40% (Jaccard similarity)
  - Personality: 20% (trait vector comparison)
  - Values: 15% (overlap percentage)
  - Lifestyle: 15% (response similarity)
  - Communication: 10% (style alignment)
- Score range: 0-100
- Automatic match history to prevent repeated matches

✅ **Background Matchmaking Worker**
- Processes queue every 5 seconds
- Transaction-safe matching to prevent race conditions
- Automatic conversation creation
- Match locking and history recording

✅ **Real-time Messaging**
- Socket.IO powered messaging
- Message read receipts
- Typing indicators
- Anonymous identity system
- Anonymous chat before reveal

✅ **Reveal System**
- Mutual consent reveal mechanism
- Request/accept/reject flow
- Profile visibility after reveal
- Match status transitions

✅ **Database**
- 50+ relational tables
- Comprehensive data modeling
- Automatic migrations
- Seed scripts for master data

## Project Structure

```
backend/
├── src/
│   ├── config/              # Configuration management
│   ├── controllers/         # Request handlers (can be added)
│   ├── middleware/          # Auth, error handling
│   ├── repositories/        # Data access layer
│   ├── services/            # Business logic
│   │   ├── auth.service.ts
│   │   ├── onboarding.service.ts
│   │   ├── matching.service.ts
│   │   └── socket.service.ts
│   ├── routes/              # API endpoints
│   ├── types/               # TypeScript interfaces
│   ├── utils/               # Utilities (JWT, errors, logger, validators)
│   ├── workers/             # Background jobs
│   │   └── matchmaking.worker.ts
│   ├── database/            # Seed scripts
│   └── index.ts             # App entry point
├── prisma/
│   ├── schema.prisma        # Database schema
│   └── migrations/          # Schema migrations
├── .env.example             # Environment template
├── Dockerfile               # Container image
├── docker-compose.yml       # Local development setup
├── package.json             # Dependencies
└── tsconfig.json            # TypeScript config
```

## Quick Start

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Docker & Docker Compose (optional)

### Local Setup

#### 1. Clone and install

```bash
cd backend
npm install
```

#### 2. Setup environment

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/whispr"
JWT_SECRET="your-super-secret-key"
NODE_ENV="development"
PORT=3001
```

#### 3. Setup database

```bash
# Create migrations
npm run prisma:migrate:dev

# Seed master data
npm run prisma:seed
```

#### 4. Start server

```bash
npm run dev
```

Server will start on `http://localhost:3001`

### Docker Setup

Easiest way to get everything running:

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f backend

# Stop services
docker-compose down
```

This starts:
- PostgreSQL on port 5432
- Redis on port 6379
- Backend on port 3001

## API Endpoints

### Authentication

```
POST /api/auth/signup           - Register user
POST /api/auth/login            - Login user
POST /api/auth/refresh          - Refresh access token
POST /api/auth/logout           - Logout user
POST /api/auth/logout-all       - Logout from all devices
```

### Onboarding

```
GET /api/onboarding/progress    - Get onboarding progress
GET /api/onboarding/flow        - Get onboarding steps
POST /api/onboarding/save       - Save onboarding data
POST /api/onboarding/complete   - Mark as complete
```

### User Profile

```
GET /api/user/me                - Get current user
PUT /api/user/profile           - Update profile
```

### Presence

```
POST /api/presence/heartbeat    - Update heartbeat
POST /api/presence/available    - Mark as available
POST /api/presence/unavailable  - Mark as unavailable
GET /api/presence/status        - Get presence status
```

### Matchmaking

```
POST /api/matchmaking/join      - Join matching queue
POST /api/matchmaking/leave     - Leave matching queue
GET /api/matchmaking/status     - Get queue status
```

### Matches

```
GET /api/matches/current        - Get active match
POST /api/matches/end           - End a match
POST /api/matches/reveal/request - Request reveal
POST /api/matches/reveal/accept  - Accept reveal
POST /api/matches/reveal/reject  - Reject reveal
```

### Messages

```
GET /api/messages/conversation/:conversationId
POST /api/messages/send         - Send message
POST /api/messages/mark-read    - Mark message as read
```

## Socket.IO Events

### Connection

```javascript
io.connect({ auth: { token: 'jwt_token' } })
```

### Messaging

```javascript
// Send message
socket.emit('message:send', { conversationId, content })

// Receive message
socket.on('message:receive', (message) => {})

// Mark as read
socket.emit('message:read', { messageId, conversationId })
socket.on('message:read', (data) => {})

// Typing indicators
socket.emit('typing:start', { conversationId })
socket.emit('typing:end', { conversationId })
socket.on('typing:start', (data) => {})
socket.on('typing:end', (data) => {})
```

### Match Events

```javascript
socket.on('match:found', (matchData) => {
  // Open matchData.conversationId for the new chat session
})
socket.on('match:ended', (data) => {})
socket.on('reveal:request', (data) => {})
socket.on('reveal:accepted', (data) => {})
```

### Presence

```javascript
socket.emit('presence:online')
socket.emit('presence:offline')
socket.on('presence:update', (data) => {})
```

## Matching Algorithm

### Hard Filters (Required)

1. **Gender Preference**: Must match preferred genders
2. **Age Range**: Must be within min/max age
3. **Distance**: Must be within distance radius
4. **Relationship Goal**: Should align (optional)
5. **Match History**: No repeated matches within 30 days

### Soft Scoring (Weighted)

```
finalScore = (interests × 0.40) +
             (personality × 0.20) +
             (values × 0.15) +
             (lifestyle × 0.15) +
             (communication × 0.10)
```

**Scoring Methods:**

- **Interests**: Jaccard similarity (shared / total unique)
- **Personality**: Normalized vector difference (0-10 scale)
- **Values**: Overlap percentage
- **Lifestyle**: Response similarity scoring
- **Communication**: Style alignment percentage

## Database Schema Highlights

### Core Tables

- **User**: Core user account
- **UserProfile**: User profile information
- **Session**: JWT session management

### Onboarding

- **OnboardingProgress**: Track user progress
- **OnboardingStep**: Onboarding workflow
- **OnboardingQuestion**: Step questions
- **QuestionOption**: Question options
- **UserAnswer**: User answers storage

### Preferences & Matching

- **UserInterest**: Selected interests
- **UserValue**: Selected values
- **UserPersonalityScore**: Personality trait scores
- **UserCommunicationStyle**: Communication styles
- **UserMatchPreference**: Match criteria
- **UserPreferredGender**: Preferred genders
- **UserLifestyleResponse**: Lifestyle answers
- **UserMatchingVector**: Cached scoring vectors

### Matching & Messaging

- **MatchingQueueEntry**: Queue management
- **Match**: Active/ended matches
- **MatchHistory**: Historical matches
- **Conversation**: Chat conversations
- **Message**: Chat messages
- **UserPresence**: Online status

## Background Workers

### Matchmaking Worker

Runs every 5 seconds (configurable):

```bash
npm run worker:matchmaking
```

**Process:**
1. Fetch all WAITING users
2. For each user:
   - Find eligible candidates
   - Calculate compatibility scores
   - Select best match
3. Lock both users in transaction
4. Create match & conversation
5. Update queue and presence
6. Add to match history

## Environment Variables

```env
# Server
PORT=3001
NODE_ENV=development
LOG_LEVEL=debug

# Database
DATABASE_URL=postgresql://...

# JWT
JWT_SECRET=your-secret
JWT_EXPIRY=7d
JWT_REFRESH_SECRET=your-refresh-secret
JWT_REFRESH_EXPIRY=30d

# Firebase (for OAuth)
FIREBASE_PROJECT_ID=...
FIREBASE_PRIVATE_KEY=...
FIREBASE_CLIENT_EMAIL=...

# Redis
REDIS_URL=redis://localhost:6379

# Matchmaking
MATCHMAKING_WORKER_INTERVAL=5000
PRESENCE_HEARTBEAT_INTERVAL=30000
PRESENCE_TIMEOUT=60000
MATCH_COOLDOWN_DAYS=30

# Frontend
FRONTEND_URL=http://localhost:3000

# Email
RESEND_API_KEY=your-api-key

# Swagger
SWAGGER_ENABLED=true

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

## Testing

```bash
# Run tests
npm test

# With coverage
npm run test:coverage

# Watch mode
npm run test -- --watch
```

## Production Deployment

### Build

```bash
npm run build
npm start
```

### Docker

```bash
# Build image
docker build -t whispr-backend:latest .

# Run container
docker run -p 3001:3001 \
  -e DATABASE_URL="..." \
  -e JWT_SECRET="..." \
  whispr-backend:latest
```

### Kubernetes (Example)

```bash
# Create secret
kubectl create secret generic whispr-backend \
  --from-literal=DATABASE_URL="..." \
  --from-literal=JWT_SECRET="..."

# Deploy
kubectl apply -f k8s/deployment.yaml
```

## Performance Considerations

✅ **Optimizations:**
- Database indexing on all foreign keys and common queries
- Connection pooling via Prisma
- Redis caching for session management (future)
- Background worker for matching (non-blocking)
- Transaction-safe operations to prevent race conditions

⚡ **Scalability:**
- Horizontal scaling with load balancer
- Read replicas for PostgreSQL
- Redis for distributed caching
- WebSocket connection pooling with Socket.IO
- Worker processes for background jobs

## Security

✅ **Implemented:**
- JWT authentication with expiry
- Password hashing with bcrypt
- CORS protection
- Rate limiting
- Helmet.js security headers
- Input validation with Zod
- SQL injection prevention via Prisma

🔒 **Recommended:**
- Enable HTTPS in production
- Use strong JWT secrets
- Implement 2FA for user accounts
- Regular security audits
- Database encryption at rest
- Secrets management service

## Monitoring & Logging

- Winston logger with file rotation
- Debug logging in development
- Error tracking and reporting
- Health check endpoint
- Metrics for matching performance

## License

MIT

## Support

For issues, questions, or contributions, please contact the Whispr team.
