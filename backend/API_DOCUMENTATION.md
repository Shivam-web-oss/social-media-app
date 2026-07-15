# Whispr API Documentation

## Authentication

All endpoints (except auth) require JWT token in Authorization header:

```
Authorization: Bearer <jwt_token>
```

## Response Format

### Success Response

```json
{
  "success": true,
  "data": { /* response data */ }
}
```

### Error Response

```json
{
  "success": false,
  "message": "Error message"
}
```

---

## Auth Endpoints

### POST /api/auth/signup

Register a new user

**Request:**
```json
{
  "email": "user@example.com",
  "password": "securePassword123",
  "authProvider": "email"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "email": "user@example.com",
      "profile": null
    },
    "accessToken": "eyJhbGc...",
    "refreshToken": "eyJhbGc..."
  }
}
```

### POST /api/auth/login

Login user

**Request:**
```json
{
  "email": "user@example.com",
  "password": "securePassword123"
}
```

**Response:** Same as signup

### POST /api/auth/refresh

Refresh access token

**Request:**
```json
{
  "refreshToken": "eyJhbGc..."
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGc..."
  }
}
```

### POST /api/auth/logout

Logout user (requires auth)

---

## Onboarding Endpoints

### GET /api/onboarding/progress

Get current onboarding progress

**Response:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "userId": 1,
    "currentStep": 0,
    "lastCompletedStep": -1,
    "completed": false
  }
}
```

### GET /api/onboarding/flow

Get available onboarding steps

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "title": "Profile",
      "description": "Set up your profile",
      "stepOrder": 0,
      "questions": [
        {
          "id": 1,
          "questionType": "text",
          "questionText": "What's your name?",
          "required": true,
          "options": []
        }
      ]
    }
  ]
}
```

### POST /api/onboarding/save

Save onboarding data for a step

**Request:**
```json
{
  "step": 0,
  "name": "John Doe",
  "dob": "1995-01-15T00:00:00Z",
  "genderId": 1,
  "avatarId": 1,
  "city": "New York",
  "bio": "Adventure seeker"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "userId": 1,
    "currentStep": 1,
    "lastCompletedStep": 0
  }
}
```

### POST /api/onboarding/complete

Mark onboarding as complete

**Response:**
```json
{
  "success": true,
  "message": "Onboarding completed successfully",
  "data": {
    "completed": true,
    "completedAt": "2024-01-15T10:30:00Z"
  }
}
```

---

## User Endpoints

### GET /api/user/me

Get current user profile

**Response:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "email": "user@example.com",
    "profile": {
      "name": "John Doe",
      "bio": "Adventure seeker",
      "anonymousUsername": "SilentNomad"
    }
  }
}
```

### PUT /api/user/profile

Update user profile

**Request:**
```json
{
  "bio": "Updated bio",
  "city": "Los Angeles"
}
```

---

## Presence Endpoints

### POST /api/presence/heartbeat

Update user presence (heartbeat)

**Response:**
```json
{
  "success": true,
  "data": {
    "userId": 1,
    "lastSeenAt": "2024-01-15T10:30:00Z"
  }
}
```

### POST /api/presence/available

Mark user as available for matching

**Response:**
```json
{
  "success": true,
  "data": {
    "userId": 1,
    "availableForMatching": true
  }
}
```

### POST /api/presence/unavailable

Mark user as unavailable

### GET /api/presence/status

Get user presence status

---

## Matchmaking Endpoints

### POST /api/matchmaking/join

Join matchmaking queue

**Response:**
```json
{
  "success": true,
  "message": "Added to matchmaking queue",
  "data": {
    "id": 1,
    "userId": 1,
    "status": "WAITING",
    "joinedAt": "2024-01-15T10:30:00Z"
  }
}
```

### POST /api/matchmaking/leave

Leave matchmaking queue

### GET /api/matchmaking/status

Get queue status

---

## Match Endpoints

### GET /api/matches/current

Get current active match

**Response:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "user1Id": 1,
    "user2Id": 2,
    "compatibilityScore": 87,
    "status": "ACTIVE",
    "conversation": {
      "id": 1,
      "messages": [
        {
          "id": 1,
          "content": "Hi there!",
          "senderId": 1,
          "createdAt": "2024-01-15T10:30:00Z"
        }
      ]
    }
  }
}
```

### POST /api/matches/end

End a match

**Request:**
```json
{
  "matchId": 1
}
```

### POST /api/matches/reveal/request

Request to reveal identity

**Request:**
```json
{
  "matchId": 1
}
```

### POST /api/matches/reveal/accept

Accept reveal request

**Request:**
```json
{
  "matchId": 1
}
```

**Response:**
```json
{
  "success": true,
  "message": "Reveal accepted",
  "data": {
    "id": 1,
    "status": "REVEALED",
    "user1": {
      "id": 1,
      "email": "user1@example.com",
      "profile": { /* full profile */ }
    },
    "user2": {
      "id": 2,
      "email": "user2@example.com",
      "profile": { /* full profile */ }
    }
  }
}
```

### POST /api/matches/reveal/reject

Reject reveal request

---

## Message Endpoints

### GET /api/messages/conversation/:conversationId

Get conversation messages

**Response:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "matchId": 1,
    "messages": [
      {
        "id": 1,
        "conversationId": 1,
        "sender": {
          "id": 1,
          "anonymousUsername": "SilentNomad"
        },
        "content": "Hi!",
        "isRead": true,
        "createdAt": "2024-01-15T10:30:00Z"
      }
    ]
  }
}
```

### POST /api/messages/send

Send a message

**Request:**
```json
{
  "conversationId": 1,
  "content": "Hello there!"
}
```

### POST /api/messages/mark-read

Mark message as read

**Request:**
```json
{
  "messageId": 1
}
```

---

## Socket.IO Events

### Connection

```javascript
const socket = io('http://localhost:3001', {
  auth: {
    token: 'jwt_token'
  }
});
```

### Messaging Events

**Send message:**
```javascript
socket.emit('message:send', {
  conversationId: 1,
  content: 'Hello!'
});
```

**Receive message:**
```javascript
socket.on('message:receive', (message) => {
  console.log('New message:', message);
});
```

**Typing:**
```javascript
socket.emit('typing:start', { conversationId: 1 });
socket.emit('typing:end', { conversationId: 1 });

socket.on('typing:start', (data) => {});
socket.on('typing:end', (data) => {});
```

### Match Events

```javascript
socket.on('match:found', (matchData) => {
  // User got matched and can open matchData.conversationId
  // {
  //   matchId,
  //   conversationId,
  //   userId,
  //   matchedUserId,
  //   matchedUser: { id, anonymousUsername, avatar, bio },
  //   compatibilityScore,
  //   status,
  //   createdAt
  // }
});

socket.on('match:ended', (data) => {
  // Match ended
});

socket.on('reveal:request', (data) => {
  // Reveal requested by other user
});
```

---

## Error Codes

| Code | Message | Description |
|------|---------|-------------|
| 400 | Validation failed | Invalid request data |
| 401 | Unauthorized | Invalid or missing token |
| 403 | Forbidden | No permission for this action |
| 404 | Not found | Resource not found |
| 409 | Conflict | Resource already exists |
| 500 | Internal Server Error | Server error |

---

## Rate Limiting

API is rate limited to 100 requests per 15 minutes per IP.

Response header: `X-RateLimit-Remaining`

---

## Webhooks (Future)

- Match created
- Message received
- Reveal accepted
