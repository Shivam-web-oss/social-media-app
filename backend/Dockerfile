# ==========================================
# 1. Build stage
# ==========================================
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./

# Install ALL dependencies (including devDependencies like TypeScript and Prisma)
RUN npm ci --ignore-scripts

# Copy source code and configuration files
COPY src ./src
COPY tsconfig.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./ 

# Generate Prisma client using the project's installed binary
RUN npx prisma generate

# Build TypeScript
RUN npm run build

# ==========================================
# 2. Production stage
# ==========================================
FROM node:20-alpine

WORKDIR /app

# Install dumb-init to handle signals properly
RUN apk add --no-cache dumb-init

# Copy package files
COPY package.json package-lock.json ./
COPY prisma.config.ts ./

# Install ONLY production dependencies
RUN npm ci --only=production --ignore-scripts

# COPY the generated Prisma Client directly from the builder stage
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client

# Copy built application
COPY --from=builder /app/dist ./dist

# Create logs directory
RUN mkdir -p logs

# Expose port (Note: Render defaults to PORT 10000, ensure your app listens to process.env.PORT)
EXPOSE 3001

# Health check (Adjust to 3001 or use env if needed)
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3001/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

# Use dumb-init to handle signals
ENTRYPOINT ["dumb-init", "--"]

# Start application
CMD ["node", "dist/index.js"]