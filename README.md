# NestJS JWT Authentication API

A production-ready authentication system built with NestJS, featuring JWT tokens, refresh token rotation, and comprehensive security practices.

## 🚀 Features

- **User Registration & Login** - Secure account creation with password hashing
- **JWT Authentication** - Access tokens (15min) and refresh tokens (7 days)
- **Token Rotation** - Automatic refresh token rotation for enhanced security
- **HTTP-Only Cookies** - Secure refresh token storage
- **Logout & Logout All** - Single and bulk session termination
- **Password Hashing** - bcrypt with salt rounds
- **Input Validation** - class-validator for DTOs
- **E2E Testing** - Comprehensive test coverage (20 test cases)
- **Prisma ORM** - Type-safe database access with PostgreSQL
- **Driver Adapter Pattern** - Prisma v7 with pg adapter

## 🛠️ Tech Stack

- **Framework**: NestJS 10.x
- **Language**: TypeScript 5.x
- **Database**: PostgreSQL
- **ORM**: Prisma 7.x with Driver Adapters
- **Authentication**: Passport JWT
- **Password Hashing**: bcrypt
- **Validation**: class-validator, class-transformer
- **Testing**: Jest, Supertest
- **Database Driver**: pg (node-postgres)

## 📋 Prerequisites

- Node.js 18+
- PostgreSQL 14+
- npm or yarn

## 🔧 Installation

```bash
# Clone the repository
git clone https://github.com/YOUR_USERNAME/nest-auth.git
cd nest-auth

# Install dependencies
npm install

# Install Prisma driver adapter
npm install pg @prisma/adapter-pg
```

## ⚙️ Environment Setup

Create a `.env` file in the root directory:

```env
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/nest_auth?schema=public"

# JWT Secrets (use strong random strings in production)
JWT_ACCESS_SECRET="your-access-secret-key-min-32-chars"
JWT_REFRESH_SECRET="your-refresh-secret-key-min-32-chars"

# Application
NODE_ENV="development"
PORT=3000
```

## 🐳 Docker Setup (Recommended)

The easiest way to get started is using Docker Compose:

```bash
# Start PostgreSQL
docker-compose up -d

# View logs
docker-compose logs -f postgres

# Stop services
docker-compose down

# Stop and remove volumes (deletes all data)
docker-compose down -v
```

### Database Management with Prisma Studio

Use Prisma Studio to view and edit your database:

```bash
# Open Prisma Studio (http://localhost:5555)
npx prisma studio
```

Prisma Studio provides:

- Visual database browser
- Edit records directly
- Auto-generated UI from your Prisma schema
- Perfect for development and debugging

### Docker Environment Variables

Copy and customize the Docker environment file:

```bash
cp .env.docker.example .env.docker
```

Then update your application `.env` with the Docker database URL:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/nest_auth?schema=public"
```

## 🗄️ Database Setup

```bash
# Generate Prisma Client
npx prisma generate

# Run migrations
npx prisma migrate dev

# (Optional) Open Prisma Studio to view data
npx prisma studio
```

## 🏃 Running the Application

```bash
# Development mode with hot-reload
npm run start:dev

# Production mode
npm run build
npm run start:prod

# Debug mode
npm run start:debug
```

The API will be available at `http://localhost:3000`

## 🧪 Testing

```bash

# E2E tests
npm run test:e2e

```

## 📚 API Endpoints

### Authentication

#### Register a New User

```http
POST /auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "firstName": "John",
  "lastName": "Doe"
}
```

#### Login

```http
POST /auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePass123!"
}

Response: Sets HTTP-only cookie with refresh token
{
  "accessToken": "eyJhbGci...",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe"
  }
}
```

#### Refresh Tokens

```http
POST /auth/refresh
Cookie: refreshToken=...

Response: New access token + rotated refresh token
{
  "accessToken": "eyJhbGci..."
}
```

#### Logout

```http
POST /auth/logout
Cookie: refreshToken=...

Response: Clears cookie and revokes refresh token
```

#### Logout from All Devices

```http
POST /auth/logout-all
Authorization: Bearer <access-token>

Response: Revokes all user refresh tokens
```

## 🏗️ Project Structure

```
src/
├── auth/
│   ├── dto/              # Data Transfer Objects
│   ├── guards/           # JWT Authentication Guard
│   ├── strategy/         # Passport JWT Strategy
│   ├── token/           # Token Service
│   ├── auth.controller.ts
│   ├── auth.service.ts
│   └── auth.module.ts
├── user/
│   ├── user.service.ts
│   └── user.module.ts
├── prisma/
│   ├── prisma.service.ts # Prisma Client with Driver Adapter
│   └── prisma.module.ts
├── app.module.ts
└── main.ts

prisma/
├── schema.prisma         # Database schema
└── migrations/           # Migration history

test/
├── auth.e2e-spec.ts     # E2E authentication tests
├── jest-e2e.json        # Jest E2E configuration
└── setup-e2e.ts         # Test environment setup
```

## 💾 Database Schema

```prisma
model User {
  id            String         @id @default(uuid())
  email         String         @unique
  password      String
  firstName     String?
  lastName      String?
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt
  refreshTokens RefreshToken[]
}

model RefreshToken {
  id        String   @id @default(uuid())
  token     String   @unique
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  expiresAt DateTime
  createdAt DateTime @default(now())
  isRevoked Boolean  @default(false)
}
```

## 🔐 Security Features

- **Password Hashing**: bcrypt with automatic salt generation
- **JWT Tokens**: Separate access and refresh tokens with different expiration times
- **Token Rotation**: Refresh tokens are rotated on each use, old tokens invalidated
- **HTTP-Only Cookies**: Refresh tokens stored in HTTP-only, secure, SameSite cookies
- **CSRF Protection**: SameSite cookie attribute
- **Token Revocation**: Database tracking of all refresh tokens with revocation support
- **Unique Token IDs**: JTI (JWT ID) for each refresh token to prevent collisions
- **Input Validation**: All DTOs validated using class-validator
- **Error Handling**: Proper HTTP status codes and error messages

## 🧩 Key Design Patterns

### Driver Adapter Pattern (Prisma v7)

This project uses Prisma's modern Driver Adapter pattern for database connections:

```typescript
// PrismaService with pg adapter
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });
```

**Benefits:**

- Full control over connection pooling
- Compatible with Prisma v7+
- Optimized for serverless environments
- Custom connection logic support

### Token Rotation Strategy

- Each refresh generates a new token pair
- Old refresh token is immediately revoked
- Prevents token reuse attacks
- Detects potential token theft

## 📊 Test Coverage

- ✅ **20 E2E test cases** covering all authentication flows
- Registration validation and duplicate handling
- Login with valid/invalid credentials
- Token refresh with rotation verification
- Logout with cookie clearing
- Logout all devices with JWT guard protection
- Protected route access control

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [NestJS](https://nestjs.com/) - Progressive Node.js framework
- [Prisma](https://www.prisma.io/) - Next-generation ORM
- [Passport](http://www.passportjs.org/) - Authentication middleware

---

Made with ❤️ using NestJS and TypeScript
