# Contributing Guide

## Getting Started

1. Clone the repository
2. Install dependencies: `npm install`
3. Setup .env file
4. Setup database: `npm run prisma:migrate:dev`
5. Run tests: `npm test`
6. Start development: `npm run dev`

## Development Workflow

### Branch Naming

- Feature: `feature/feature-name`
- Bug fix: `fix/bug-name`
- Hotfix: `hotfix/issue-name`

### Commit Messages

Use semantic commit messages:

```
feat: add new feature
fix: resolve bug
docs: update documentation
refactor: improve code structure
test: add tests
chore: update dependencies
```

### Code Style

- Run `npm run lint` to check code style
- Run `npm run lint:fix` to auto-fix
- Run `npm run type-check` to check types

### Testing

- Write tests for new features
- Run `npm test` before submitting PR
- Aim for >80% code coverage

## Making Changes

### Adding a New API Endpoint

1. Create route in `src/routes/`
2. Create service in `src/services/` if needed
3. Create repository in `src/repositories/` if needed
4. Add validation if needed
5. Write tests
6. Update API_DOCUMENTATION.md

### Modifying Database Schema

1. Create migration: `npm run prisma:migrate:dev --name migration_name`
2. Update `prisma/schema.prisma`
3. Run migration: `npm run prisma:migrate:dev`
4. Update seed script if needed

### Adding New Dependencies

```bash
# Check license compatibility
npm install package-name

# Update package-lock.json
npm install
```

## Pull Request Process

1. Fork the repository
2. Create feature branch
3. Make changes
4. Run tests and linting
5. Commit with semantic messages
6. Push to fork
7. Create PR with description
8. Address review comments
9. Wait for approval

## Code Review Guidelines

- Check for code quality
- Verify tests are included
- Ensure no security vulnerabilities
- Check performance implications
- Verify documentation is updated

## Architecture Decisions

### Validation Layer

- Use Zod for runtime validation
- Validate at route level for incoming data
- Validate at service level for business logic

### Error Handling

- Use custom AppError class
- Throw specific error types (ValidationError, NotFoundError, etc.)
- Middleware catches and formats responses

### Database Access

- Use repositories for data access
- Avoid direct Prisma calls outside repositories
- Use transactions for multi-step operations

### Service Layer

- Encapsulate business logic
- Use dependency injection
- Keep services focused on single responsibility

## Performance Guidelines

- Add indexes for frequently queried fields
- Use select to limit fields returned
- Implement pagination for large datasets
- Cache computed values
- Use transactions to prevent race conditions

## Security Guidelines

- Never log sensitive data
- Validate all inputs
- Use parameterized queries (Prisma handles this)
- Implement rate limiting
- Use HTTPS in production
- Rotate secrets regularly
- Sanitize error messages

## Testing Guidelines

- Unit tests for business logic
- Integration tests for API endpoints
- Mock external services
- Test edge cases
- Test error scenarios

## Documentation

- Update API_DOCUMENTATION.md for new endpoints
- Add JSDoc comments for complex functions
- Update README.md for major changes
- Document environment variables
- Add examples for new features

## Reporting Issues

Include:
- Description of issue
- Steps to reproduce
- Expected behavior
- Actual behavior
- Environment details
- Screenshots if applicable
- Error logs

## Feature Requests

Include:
- Use case description
- Proposed solution
- Alternative solutions
- Potential impact
- Related issues/features

## Questions?

- Check documentation
- Review existing code
- Open a discussion
- Contact maintainers

## Code of Conduct

- Be respectful
- No harassment or discrimination
- Constructive feedback only
- Inclusive environment

---

Thank you for contributing to Whispr! 🎯
