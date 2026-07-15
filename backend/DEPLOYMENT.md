# Deployment Guide

## Prerequisites

- Docker & Docker Compose (for containerized deployment)
- Node.js 18+ (for local deployment)
- PostgreSQL 14+ (for local deployment)
- Redis 7+ (optional, for caching)
- SSL certificates (for production)

## Local Deployment

### Development

```bash
# Install dependencies
npm install

# Setup database
npm run prisma:migrate:dev
npm run prisma:seed

# Start dev server
npm run dev
```

Server runs on `http://localhost:3001`

### Production Build

```bash
# Build
npm run build

# Start
npm start
```

## Docker Deployment

### Single Container

```bash
# Build image
docker build -t whispr-backend:latest .

# Run container
docker run -d \
  --name whispr-backend \
  -p 3001:3001 \
  -e DATABASE_URL="postgresql://user:pass@host:5432/whispr" \
  -e JWT_SECRET="your-secret-key" \
  -e NODE_ENV="production" \
  whispr-backend:latest
```

### Docker Compose (Recommended for Local)

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f backend

# Stop services
docker-compose down

# Remove volumes
docker-compose down -v
```

## Kubernetes Deployment

### Prerequisites

- kubectl configured
- Kubernetes cluster (1.24+)
- Helm (optional)

### Deployment Steps

#### 1. Create namespace

```bash
kubectl create namespace whispr
```

#### 2. Create secrets

```bash
kubectl create secret generic whispr-backend-secrets \
  --from-literal=DATABASE_URL="postgresql://..." \
  --from-literal=JWT_SECRET="..." \
  --from-literal=REDIS_URL="..." \
  -n whispr
```

#### 3. Create ConfigMap

```bash
kubectl create configmap whispr-backend-config \
  --from-literal=NODE_ENV=production \
  --from-literal=PORT=3001 \
  -n whispr
```

#### 4. Deploy

```bash
kubectl apply -f k8s/deployment.yaml -n whispr
kubectl apply -f k8s/service.yaml -n whispr
kubectl apply -f k8s/ingress.yaml -n whispr
```

#### 5. Verify

```bash
kubectl get pods -n whispr
kubectl get services -n whispr
kubectl logs -f deployment/whispr-backend -n whispr
```

### Example K8s Manifests

**deployment.yaml:**
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: whispr-backend
  namespace: whispr
spec:
  replicas: 3
  selector:
    matchLabels:
      app: whispr-backend
  template:
    metadata:
      labels:
        app: whispr-backend
    spec:
      containers:
      - name: whispr-backend
        image: whispr-backend:latest
        imagePullPolicy: Always
        ports:
        - containerPort: 3001
          name: http
        envFrom:
        - configMapRef:
            name: whispr-backend-config
        - secretRef:
            name: whispr-backend-secrets
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /health
            port: 3001
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 3001
          initialDelaySeconds: 5
          periodSeconds: 5
```

**service.yaml:**
```yaml
apiVersion: v1
kind: Service
metadata:
  name: whispr-backend
  namespace: whispr
spec:
  type: ClusterIP
  selector:
    app: whispr-backend
  ports:
  - port: 80
    targetPort: 3001
    protocol: TCP
```

## AWS Deployment

### Using ECR & ECS

#### 1. Create ECR Repository

```bash
aws ecr create-repository --repository-name whispr-backend
```

#### 2. Build and Push Image

```bash
docker build -t whispr-backend:latest .
docker tag whispr-backend:latest <aws-account>.dkr.ecr.<region>.amazonaws.com/whispr-backend:latest
docker push <aws-account>.dkr.ecr.<region>.amazonaws.com/whispr-backend:latest
```

#### 3. Create RDS PostgreSQL Instance

```bash
aws rds create-db-instance \
  --db-instance-identifier whispr-db \
  --db-instance-class db.t3.micro \
  --engine postgres \
  --allocated-storage 20
```

#### 4. Create ECS Task Definition

```json
{
  "family": "whispr-backend",
  "containerDefinitions": [
    {
      "name": "whispr-backend",
      "image": "<aws-account>.dkr.ecr.<region>.amazonaws.com/whispr-backend:latest",
      "portMappings": [
        {
          "containerPort": 3001,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "NODE_ENV",
          "value": "production"
        },
        {
          "name": "PORT",
          "value": "3001"
        }
      ],
      "secrets": [
        {
          "name": "DATABASE_URL",
          "valueFrom": "arn:aws:secretsmanager:..."
        }
      ]
    }
  ]
}
```

#### 5. Create ECS Service

```bash
aws ecs create-service \
  --cluster whispr-cluster \
  --service-name whispr-backend \
  --task-definition whispr-backend \
  --desired-count 3
```

### Using Elastic Beanstalk

```bash
# Initialize Beanstalk
eb init -p "Node.js 18" whispr-backend

# Create environment
eb create whispr-backend-prod

# Deploy
eb deploy

# View logs
eb logs
```

## Heroku Deployment

```bash
# Login
heroku login

# Create app
heroku create whispr-backend

# Set environment variables
heroku config:set \
  NODE_ENV=production \
  JWT_SECRET=your-secret-key

# Add PostgreSQL addon
heroku addons:create heroku-postgresql:standard-0

# Deploy
git push heroku main

# View logs
heroku logs --tail
```

## DigitalOcean App Platform

1. Connect GitHub repository
2. Configure app spec (app.yaml):

```yaml
services:
- name: whispr-backend
  github:
    repo: your-repo
    branch: main
  build_command: npm run build
  run_command: npm start
  http_port: 3001
  envs:
  - key: NODE_ENV
    value: production
  - key: JWT_SECRET
    value: ${JWT_SECRET}
  - key: DATABASE_URL
    value: ${DATABASE_URL}

databases:
- name: whispr-db
  engine: PG
  version: "14"
```

## Production Checklist

- [ ] Use strong JWT secrets (minimum 32 characters)
- [ ] Enable HTTPS/TLS
- [ ] Setup database backups
- [ ] Configure monitoring and alerting
- [ ] Setup log aggregation
- [ ] Enable CORS for frontend domain only
- [ ] Configure rate limiting appropriately
- [ ] Setup health check endpoints
- [ ] Enable database connection pooling
- [ ] Configure Redis caching
- [ ] Setup CDN for static assets
- [ ] Enable database encryption
- [ ] Setup secrets management
- [ ] Configure auto-scaling
- [ ] Setup performance monitoring
- [ ] Configure error tracking (Sentry, etc.)

## Scaling Considerations

### Horizontal Scaling

- Load balance between multiple backend instances
- Use managed database service (RDS, Cloud SQL, etc.)
- Redis for distributed caching
- Message queue (Bull/Redis) for background jobs

### Database Optimization

- Add indexes on frequently queried fields
- Use read replicas for read-heavy queries
- Connection pooling with PgBouncer
- Regular VACUUM and ANALYZE

### Caching Strategy

- Redis for session storage
- Cache matching vectors periodically
- Cache master data (genders, interests, etc.)
- Redis pub/sub for Socket.IO adapter

### Monitoring

- CPU and memory usage
- Database connection pool stats
- API response times
- Error rates
- WebSocket connection count
- Queue length

## Backup Strategy

### Database

```bash
# Manual backup
pg_dump -U user -h host whispr > backup.sql

# Restore
psql -U user -h host whispr < backup.sql

# Automated (cron job)
0 2 * * * /backup-script.sh
```

### Redis

```bash
# Enable AOF in Redis config
appendonly yes
appendfsync everysec

# Regular snapshots
BGSAVE
```

## Disaster Recovery

- Automated backups to S3/Cloud Storage
- Database replication
- Read replicas in different regions
- Regular restoration testing
- Documented recovery procedures

## Performance Tuning

### Database

```sql
-- Add missing indexes
CREATE INDEX idx_user_is_active ON "User"("isActive");
CREATE INDEX idx_match_status ON "Match"("status");
CREATE INDEX idx_queue_status ON "MatchingQueueEntry"("status");

-- VACUUM and ANALYZE
VACUUM ANALYZE;
```

### Node.js

- Set `NODE_ENV=production`
- Use cluster mode for CPU-intensive tasks
- Tune V8 heap size
- Enable HTTP/2 with reverse proxy

### Redis

- Set appropriate maxmemory policy
- Enable persistence for important data
- Monitor key eviction rates

## Security in Production

- Disable debug logging
- Use environment variables for secrets
- Enable HTTPS only
- Set secure CORS headers
- Rate limit aggressively
- Implement API key authentication for service-to-service
- Regular security audits
- Keep dependencies updated
- Use secrets management service

## Monitoring Stack

### Recommended Tools

- **Monitoring**: Prometheus + Grafana
- **Logging**: ELK Stack or Splunk
- **Error Tracking**: Sentry
- **APM**: New Relic or Datadog
- **Status Page**: StatusPage.io

### Key Metrics to Track

- Request latency (p50, p95, p99)
- Error rate
- Database query time
- WebSocket connection count
- Matchmaking worker latency
- Redis memory usage
- Database connection pool utilization

## Cost Optimization

- Use spot instances for non-critical workloads
- Right-size database and cache instances
- Implement data retention policies
- Archive old messages
- Use CDN for static assets
- Consolidate logs and metrics
- Optimize database queries
