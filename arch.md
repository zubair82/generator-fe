# ExamSimula Architecture & Engineering Specification

This document provides a comprehensive architectural breakdown of the **ExamSimula** platform. It details both the holistic system-level topology—connecting all microservices, frontends, shared datastores, object storage, and observability agents—and the modular internal architecture of each independent service.

---

## 1. Executive & System Overview

ExamSimula is an end-to-end, AI-powered educational testing ecosystem designed for two primary stakeholders:
1. **Tutors & Content Creators (Generator Ecosystem)**: Ingest handwritten or formatted PDFs, extract questions/diagrams/notes using Vision-Language Models (VLMs), procedurally synthesize question variants via a multi-agent AI pipeline, and manage exam papers and study resources.
2. **Students & Aspirants (Exam Engine Ecosystem)**: Engage in real-time, high-stakes Computer-Based Testing (CBT) that mimics national-level competitive exam interfaces (e.g., JEE, NEET, NTA), featuring real-time autosave, proctoring/violation tracking, instant grading, and radar-chart performance analytics.

### Global System Topology

The platform comprises **5 core services** supported by **PostgreSQL**, **Redis Cache**, **Cloudflare R2 Object Storage**, and **UptimeRobot Monitoring**:

```mermaid
flowchart TD
    subgraph Clients["Client Applications"]
        GFE["generator-fe (React 19 / Vite)<br/>Teacher & Admin Portal"]
        EFE["exam-engine-fe (React 18 / Vite)<br/>Student CBT Simulation"]
    end

    subgraph Observability["Synthetic Monitoring"]
        UR["UptimeRobot Synthetic Prober"]
    end

    subgraph CoreServices["Backend Microservices"]
        AUTH["auth-service (FastAPI)<br/>OAuth 2.0 & Opaque Sessions"]
        GEN["generator (FastAPI)<br/>VLM Parsing & AI Variant Pipeline"]
        ENG["exam-engine (Go Monolith)<br/>Live CBT Engine & Grading Worker"]
    end

    subgraph Storage["Data, Cache & Storage Tier"]
        PG[("PostgreSQL Database<br/>Users, Papers, Questions, Attempts")]
        REDIS[("Redis Cache<br/>Live Exam State & Autosave")]
        R2[("Cloudflare R2 Storage<br/>PDFs, Cropped Diagrams, Assets")]
    end

    subgraph External["External Services & APIs"]
        GOOG["Google OAuth 2.0"]
        RP["Razorpay Payment Gateway"]
        VLM["VLM Providers (Gemini / Groq / Claude / OpenAI)"]
    end

    %% Client Traffic
    GFE -->|"OAuth Login & Session Checks"| AUTH
    GFE -->|"Manage Papers, Upload PDFs, Generate Variants"| GEN
    EFE -->|"Student Auth & Profile"| AUTH
    EFE -->|"Live Exam Autosave, Heartbeats & Submission"| ENG
    EFE -->|"Initiate Checkout & Verify Orders"| ENG

    %% Service to Storage
    AUTH -->|"Persist Users, Sessions, Applications"| PG
    GEN -->|"Read/Write Question Banks, Notes, Paper Metadata"| PG
    GEN -->|"Upload PDFs & Store Cropped Diagram PNGs"| R2
    GEN -->|"VLM Ingestion & Multi-Agent Inference"| VLM
    ENG -->|"Fetch Published Tests, Persist Attempts & Results"| PG
    ENG -->|"Sub-millisecond Autosaves & Timer Sync"| REDIS

    %% Cross-Service / External
    AUTH -->|"Verify Google Identity"| GOOG
    ENG -->|"Payment Verification"| RP
    GEN -.->|"Session Token Introspection"| AUTH
    ENG -.->|"Session Token Introspection"| AUTH

    %% Uptime Monitoring
    UR -->|"Health Check: /api/v1/health"| AUTH
    UR -->|"Health Check: /health"| GEN
    UR -->|"Health Check: /health"| ENG
```

---

## 2. Shared Infrastructure Components

| Component | Technology | Primary Role in Ecosystem |
| :--- | :--- | :--- |
| **PostgreSQL** | PostgreSQL 15+ (Relational Database) | Authoritative source of truth for all persistent entities: User accounts, Teacher profiles, Published Exam Papers, Structured Question Bank, Study Resources, Final Exam Submissions, Student Scorecards, and Teacher Commission Ledgers. |
| **Cache Tier** | Redis 7+ / In-Memory Buffer | High-throughput, write-heavy live test state. Caches student answer sheets every few seconds during active CBT sessions to decouple real-time testing loads from PostgreSQL. Also handles rate limiting and session validation caching. |
| **Cloudflare R2** | S3-Compatible Object Storage | Zero-egress-fee storage for heavy binary assets: Raw source exam PDFs, uploaded study notes, dynamically cropped bounding-box diagram images (`.png`), and teacher profile branding. |
| **UptimeRobot** | Synthetic Ping Monitor | Periodically polls `/health` and `/api/v1/health` probes across all three backend services (`auth-service`, `generator`, `exam-engine`). Dispatches alerts on downtime, latency degradation, or connection pool exhaustion. |

---

## 3. End-to-End Operational Workflows

### 3.1 Centralized Authentication & Session Validation

ExamSimula utilizes stateful opaque session tokens issued by `auth-service`. This allows instantaneous session revocation without waiting for JWT expiration windows.

```mermaid
sequenceDiagram
    autonumber
    actor User as Teacher / Student
    participant FE as Frontend (generator-fe / exam-engine-fe)
    participant Auth as auth-service (FastAPI)
    participant Google as Google Identity Services
    participant DB as PostgreSQL

    User->>FE: Click "Sign in with Google"
    FE->>Google: Authenticate & receive OAuth credential
    Google-->>FE: Return ID token
    FE->>Auth: POST /auth/google (credential)
    Auth->>Google: Verify token integrity & email
    Google-->>Auth: Identity confirmed (email, name, picture)
    Auth->>DB: Upsert User & generate Opaque Session Token
    DB-->>Auth: Session committed
    Auth-->>FE: Return session_token & User Profile (Role: TEACHER/STUDENT)
    FE->>FE: Store session_token in secure storage
    FE->>Auth: Subsequent requests include Bearer <session_token>
    Auth->>DB: Validate session active & not expired
```

---

### 3.2 AI Resource Ingestion & VLM Extraction (Parallel UX)

When a teacher uploads a PDF note or previous year question paper in `generator-fe`, the system initiates a parallel background extraction pipeline that extracts text, formulas (KaTeX), and cropped diagrams without blocking UI responsiveness.

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as Teacher
    participant GFE as generator-fe
    participant Gen as generator (FastAPI)
    participant R2 as Cloudflare R2
    participant VLM as Vision-Language Model
    participant DB as PostgreSQL

    Teacher->>GFE: Drag & drop PDF file
    GFE->>Gen: POST /api/v1/pdf/upload (Multipart PDF)
    par Upload to Object Storage
        Gen->>R2: Stream raw PDF to R2 bucket
        R2-->>Gen: Return permanent S3 URL
    and Start Parallel VLM Extraction
        Gen->>Gen: PyMuPDF: Render pages to high-DPI images
        Gen->>VLM: Send page images with structured extraction prompts
        VLM-->>Gen: Return structured JSON (LaTeX text, diagram coordinates)
    end
    Gen->>R2: Crop diagrams via bounding boxes & upload PNGs
    R2-->>Gen: Return diagram asset URLs
    Gen-->>GFE: Stream extraction progress & preview payload
    Teacher->>GFE: Review & edit extracted KaTeX / formulas
    GFE->>Gen: POST /api/v1/study_resources (Save finalized resource)
    Gen->>DB: Persist Resource & extracted questions to PostgreSQL
    DB-->>Gen: Confirmed
    Gen-->>GFE: Return Resource ID (Status: READY)
```

---

### 3.3 Multi-Agent AI Variant Generation Pipeline

The `generator` service contains a 4-stage procedural agent pipeline that transforms an existing question into novel, mathematically verified exam variants.

```mermaid
flowchart LR
    OriginalQ["Original Question<br/>(Stem, Options, Solution)"] --> Triage["Stage 1: Triage Agent<br/>Identify concept, difficulty,<br/>and numerical parameters"]
    Triage --> Generator["Stage 2: Generator Agent<br/>Synthesize variant scenario<br/>& perturb numbers"]
    Generator --> Verifier["Stage 3: Verifier Agent<br/>Inspect KaTeX syntax,<br/>distractors & ambiguities"]
    Verifier --> Sandbox["Stage 4: Python Sandbox<br/>Execute deterministic code<br/>to verify numerical answer"]
    Sandbox -->|"Tests Pass"| VerifiedQ["Verified Variant Question<br/>Committed to Database"]
    Sandbox -->|"Computation Mismatch"| Generator
```

---

### 3.4 Live Exam Taking, Autosave & Asynchronous Grading

The live testing experience is optimized for zero data loss and sub-10ms response times by separating real-time state writes from final grading.

```mermaid
sequenceDiagram
    autonumber
    actor Student as Student
    participant EFE as exam-engine-fe
    participant Eng as exam-engine (Go)
    participant Redis as Redis Cache
    participant Queue as Go Channel (PubSub)
    participant Worker as Submission Worker
    participant DB as PostgreSQL

    Student->>EFE: Launch Exam
    EFE->>Eng: POST /api/v1/exams/:id/start
    Eng->>DB: Load paper questions & initialize attempt record
    Eng->>Redis: Set initial exam timer & state
    Eng-->>EFE: Deliver exam questions & duration

    loop Every question answer / mark / navigation
        EFE->>Eng: PATCH /api/v1/exams/:id/autosave (question_id, selected_option, time_spent)
        Eng->>Redis: HSET exam:{attempt_id}:answers (sub-millisecond write)
        Redis-->>Eng: OK
        Eng-->>EFE: 204 No Content (Acknowledged)
    end

    Student->>EFE: Click "Submit Exam"
    EFE->>Eng: POST /api/v1/exams/:id/submit
    Eng->>Redis: Fetch consolidated answer sheet & lock attempt
    Redis-->>Eng: Complete live answers
    Eng->>Queue: Dispatch pubsub.SubmissionPayload into Go Channel
    Eng-->>EFE: 202 Accepted (Exam Submitted Successfully)

    Note over Queue,Worker: Asynchronous Processing in Background Goroutines
    Queue->>Worker: Dequeue SubmissionPayload
    Worker->>DB: Query correct answer keys & marking rules (+4 / -1)
    Worker->>Worker: Grade answers, compute accuracy, subject percentiles
    Worker->>DB: Write final Scorecard & update Attempt status to EVALUATED
    Worker->>Redis: Invalidate live exam cache
    
    Student->>EFE: View Report Screen
    EFE->>Eng: GET /api/v1/exams/:id/report
    Eng->>DB: Fetch scored results & radar-chart metrics
    DB-->>Eng: Scored payload
    Eng-->>EFE: Render detailed score breakdown & solutions
```

---

## 4. Modular Architecture of Each Service

### 4.1 Service 1: `auth-service` (Authentication & Identity)

* **Role**: Centralized authentication server, identity provider, and teacher application lifecycle manager.
* **Technology Stack**: Python 3.11+, FastAPI, SQLAlchemy, PostgreSQL, Google Auth Client (`google-auth`).

```
auth-service/
├── app/
│   ├── api/
│   │   └── v1/
│   │       ├── endpoints/
│   │       │   ├── auth.py          # Google OAuth, login, session validation, logout
│   │       │   ├── teacher.py       # Teacher directory, verification, profile updates
│   │       │   └── application.py   # Teacher onboarding applications & approval workflow
│   │       └── router.py            # API V1 router aggregation
│   ├── core/
│   │   ├── config.py                # Environment configuration & CORS origins
│   │   ├── database.py              # SQLAlchemy engine & session factory
│   │   └── security.py              # Opaque token generation & hashing
│   ├── models/
│   │   ├── user.py                  # User entity (role: STUDENT, TEACHER, ADMIN)
│   │   ├── session.py               # Stateful session model (token_hash, expires_at)
│   │   ├── teacher_detail.py        # Teacher metadata, bio, subjects, payouts
│   │   └── teacher_application.py   # Pending, Approved, Rejected teacher requests
│   └── schemas/
│       ├── user.py                  # Pydantic schemas for user serialization
│       └── auth.py                  # OAuth payloads & token responses
├── main.py                          # FastAPI application initialization & middleware
└── requirements.txt
```

#### Key Architecture Principles:
1. **Opaque Stateful Sessions**: Tokens are cryptographically random 256-bit strings stored in the `sessions` table. Unlike stateless JWTs, sessions can be instantly invalidated on logout or password/credential changes.
2. **Role-Based Access Control (RBAC)**: Supports `STUDENT`, `TEACHER`, and `ADMIN`. Dependent microservices query `auth-service` or validate the shared session table directly.
3. **Teacher Verification Lifecycle**: Teachers begin in a pending state until their application is reviewed and approved via the admin endpoints.

---

### 4.2 Service 2: `generator` (AI Extraction & Question Engineering)

* **Role**: High-precision PDF parser, diagram bounding-box cropper, VLM interface, and procedural multi-agent variant generation engine.
* **Technology Stack**: Python 3.11+, FastAPI, PyMuPDF (fitz), Pillow, SQLAlchemy, Boto3 (Cloudflare R2), Gemini/Claude/Groq/OpenAI APIs.

```
generator/
├── app/
│   ├── api/
│   │   └── routes/
│   │       ├── exam_papers.py       # Paper ingestion, question ordering, publishing
│   │       ├── study_resources.py   # Study resource creation, notes, and tags
│   │       ├── teacher_resources.py # Teacher-specific resource filtering & edits
│   │       ├── variants.py          # Trigger & manage multi-agent variant pipelines
│   │       ├── earnings.py          # Teacher content royalties & usage stats
│   │       └── pdf.py               # PDF upload, page rendering, diagram cropping
│   ├── services/
│   │   ├── pipeline.py              # ParseForge core orchestrator (PyMuPDF -> VLM -> Cropping)
│   │   ├── storage.py               # S3/R2 client for asset uploads
│   │   └── variant_generation/
│   │       ├── orchestrator.py      # Coordinates the 4 variant synthesis stages
│   │       ├── triage.py            # Classifies question difficulty and concept bounds
│   │       ├── generator.py         # LLM prompt synthesizing new scenarios/equations
│   │       ├── verifier.py          # KaTeX and distractor logic validation
│   │       └── sandbox.py           # Python code runner for numerical truth verification
│   ├── vlm_adapters/
│   │   ├── base.py                  # Abstract Base Class for VLM providers
│   │   ├── gemini_adapter.py        # Google Gemini Flash/Pro multimodal integration
│   │   ├── groq_adapter.py          # Groq Llama Vision high-speed inference
│   │   ├── claude_adapter.py        # Anthropic Claude multimodal integration
│   │   └── openai_adapter.py        # OpenAI GPT-4o multimodal integration
│   ├── models/                      # SQLAlchemy models for papers, questions, resources
│   └── main.py                      # FastAPI app entrypoint
```

#### Key Architecture Principles:
1. **Pluggable VLM Abstraction Layer**: All vision calls inherit from `BaseVLMAdapter`, enabling zero-code-change switching between Google Gemini, Groq, Claude, or OpenAI depending on token cost and availability.
2. **Deterministic Mathematical Verification**: Synthetic questions are not accepted based solely on LLM output; the `sandbox.py` executes mathematical calculations in an isolated Python interpreter to verify that the generated answer matches the question stem.
3. **Diagram Slicing & R2 Offloading**: Rather than storing heavy base64 strings in the database, diagrams are cropped via PyMuPDF using bounding box coordinates generated by the VLM and pushed to Cloudflare R2 as clean PNGs.

---

### 4.3 Service 3: `generator-fe` (Teacher Studio & Admin Dashboard)

* **Role**: Single Page Application for tutors to create resources, upload PDFs, inspect VLM extractions, review question variants, and manage earnings.
* **Technology Stack**: React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, KaTeX Math Rendering.

```
generator-fe/
├── src/
│   ├── components/
│   │   ├── Layout.tsx               # Primary dashboard layout & navigation sidebar
│   │   ├── MathText.tsx             # KaTeX math formula renderer
│   │   ├── ResourceCard.tsx         # Preview card for study resources
│   │   └── StatusBadge.tsx          # Color-coded badge for extraction & test states
│   ├── pages/
│   │   ├── Papers.tsx               # Storefront manager for exam papers
│   │   ├── CreatePaper.tsx          # Manual & AI paper builder
│   │   ├── Resources.tsx            # Study library listing table with action triggers
│   │   ├── AddResource.tsx          # 2-column resource creator with parallel VLM extractor
│   │   ├── VariantGen.tsx           # Multi-agent question variant studio
│   │   ├── Teachers.tsx             # Admin teacher verification directory
│   │   └── Analytics.tsx            # Content usage metrics and earnings breakdown
│   ├── services/
│   │   └── api.ts                   # Centralized Axios/Fetch client with auth interceptors
│   ├── context/
│   │   └── AuthContext.tsx          # Session provider managing teacher credentials
│   ├── App.tsx                      # Application router and protected routes
│   └── main.tsx                     # React DOM entrypoint
```

#### Key Architecture Principles:
1. **Parallel Extraction UX**: When a PDF is dropped in `AddResource.tsx`, background upload and VLM extraction begin immediately. The tutor fills out the metadata fields (Title, Exam, Topics) on the left panel while the right panel populates with extracted notes and KaTeX formulas.
2. **Tabbed Workspace with Live KaTeX Rendering**: The content panel features dual modes—Rendered View (formatted LaTeX formulas and notes) and Edit Mode (raw Markdown editing)—with fullscreen expansion for long-form lecture materials.
3. **Non-Blocking Persistence**: If extraction is still running when the tutor hits "Save", the resource is saved with an `EXTRACTING` status, allowing the user to return later once it transitions to `READY`.

---

### 4.4 Service 4: `exam-engine` (High-Throughput Live CBT Monolith)

* **Role**: Low-latency, high-concurrency engine responsible for running active exams, handling autosaves, timer synchronization, cheat detection, and asynchronous grading.
* **Technology Stack**: Go (Golang 1.21+), Gin / HTTP Server, Redis Go Client (`go-redis`), PostgreSQL driver (`pgx`), Go Channels.

```
exam-engine/
├── cmd/
│   └── server/
│       └── main.go                  # Bootstrap, routing, worker pool initialization
├── internal/
│   ├── exam/
│   │   ├── handler.go               # Start, resume, autosave, and submit endpoints
│   │   ├── service.go               # Exam lifecycle business logic
│   │   └── repository.go            # Redis cache writes & PostgreSQL attempt queries
│   ├── submission/
│   │   ├── worker.go                # Background Goroutines listening to submission channels
│   │   ├── evaluator.go             # Marking engine (Negative marking, section cutoff logic)
│   │   └── repository.go            # Persist scorecards and analytics to PostgreSQL
│   ├── purchase/
│   │   ├── handler.go               # Razorpay order generation & payment webhooks
│   │   └── service.go               # Unlocks exam entitlements upon verified transaction
│   ├── earnings/
│   │   └── service.go               # Allocates revenue shares to content-authoring tutors
│   └── shared/
│       ├── cache/
│       │   └── redis.go             # Redis connection pool & atomic hash operations
│       ├── database/
│       │   └── postgres.go          # pgxpool connection pool configuration
│       └── pubsub/
│           └── channel.go           # Internal Go channel buffer for asynchronous grading
```

#### Key Architecture Principles:
1. **Decoupled Write-Behind Caching**: In-flight exam responses are written directly to Redis hashes (`HSET exam:{attempt_id}:answers question_id option`). No database writes occur during the exam, eliminating database lock contention during concurrent test-taker surges.
2. **Asynchronous Channel-Based Evaluation**: Final submissions are pushed into an internal buffered Go channel (`pubsub.SubmissionPayload`). A pool of background worker goroutines consumes this queue, evaluates the test against answer keys, and commits results to PostgreSQL without holding client HTTP connections open.
3. **Anti-Tampering Timer Synchronization**: Exam start times and max durations are sealed in Redis upon launch. Even if a student alters their system clock, the server computes remaining time strictly using the server-side timestamp delta.

---

### 4.5 Service 5: `exam-engine-fe` (Student CBT Simulator)

* **Role**: Student-facing web application delivering a standardized, full-screen, responsive exam simulation replicating high-stakes entrance exams.
* **Technology Stack**: React 18, TypeScript, Vite, Tailwind CSS, KaTeX, Lucide Icons, Canvas / Chart.js for analytics.

```
exam-engine-fe/
├── src/
│   ├── components/
│   │   ├── ExamScreen/
│   │   │   ├── QuestionPalette.tsx  # Grid displaying state (Answered, Marked, Unvisited)
│   │   │   ├── QuestionViewer.tsx   # Stem, options, and KaTeX rendering
│   │   │   ├── TimerBar.tsx         # Remaining time countdown with grace warning
│   │   │   └── ProctorMonitor.tsx   # Fullscreen listener & tab-switch tracker
│   │   ├── MathText.tsx             # KaTeX renderer for STEM notation
│   │   └── Navbar.tsx               # Student branding & profile dropdown
│   ├── pages/
│   │   ├── Catalog.tsx              # Marketplace of available test series & mock papers
│   │   ├── Instructions.tsx         # Pre-exam instructions, syllabus & marking rules
│   │   ├── LiveExam.tsx             # Fullscreen CBT testing environment
│   │   ├── Report.tsx               # Post-exam scorecards, radar charts & solutions
│   │   └── Checkout.tsx             # Cart review & Razorpay payment trigger
│   ├── hooks/
│   │   ├── useAutosave.ts           # Debounced heartbeat sync with exam-engine
│   │   ├── useExamTimer.ts          # Tick countdown with local storage synchronization
│   │   └── useRazorpayCheckout.ts   # Razorpay SDK loader and payment modal integration
│   ├── context/
│   │   └── StudentAuthContext.tsx   # Student session management
│   └── main.tsx
```

#### Key Architecture Principles:
1. **NTA-Standard Question State Machine**: Each question dynamically transitions between five standardized states:
   * *Not Visited* (Grey)
   * *Not Answered* (Red)
   * *Answered* (Green)
   * *Marked for Review* (Purple)
   * *Answered & Marked for Review* (Purple with Green Indicator)
2. **Network Resilience & Offline Buffer**: The `useAutosave` hook retains unanswered sync queues in browser memory. If a brief Wi-Fi hiccup occurs during the test, it continues retrying automatically while the student proceeds without disruption.
3. **Proctoring Telemetry**: Fullscreen change events and document visibility state changes increment an in-session violation counter transmitted to `exam-engine` on each heartbeat.

---

## 5. Storage, Cache & Data Architecture

### 5.1 Relational Data Model (PostgreSQL)

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : has
    USERS ||--o{ TEACHER_DETAILS : profiles
    USERS ||--o{ EXAM_PAPERS : authors
    USERS ||--o{ EXAM_ATTEMPTS : attempts
    EXAM_PAPERS ||--o{ QUESTIONS : contains
    EXAM_PAPERS ||--o{ STUDY_RESOURCES : links
    QUESTIONS ||--o{ QUESTION_VARIANTS : generates
    EXAM_ATTEMPTS ||--o{ EXAM_RESPONSES : records
    EXAM_ATTEMPTS ||--|| SCORECARDS : produces

    USERS {
        uuid id PK
        string email
        string full_name
        string role "STUDENT | TEACHER | ADMIN"
        timestamp created_at
    }

    SESSIONS {
        uuid id PK
        uuid user_id FK
        string token_hash
        timestamp expires_at
    }

    EXAM_PAPERS {
        uuid id PK
        uuid author_id FK
        string title
        string exam_type "JEE_MAIN | NEET | GATE"
        int total_duration_minutes
        boolean is_published
    }

    QUESTIONS {
        uuid id PK
        uuid paper_id FK
        text question_stem
        jsonb options
        string correct_option
        text explanation
        string diagram_r2_url
    }

    EXAM_ATTEMPTS {
        uuid id PK
        uuid user_id FK
        uuid paper_id FK
        string status "IN_PROGRESS | SUBMITTED | EVALUATED"
        timestamp started_at
        timestamp submitted_at
    }

    SCORECARDS {
        uuid id PK
        uuid attempt_id FK
        float total_score
        float accuracy_percentage
        jsonb subject_breakdown
    }
```

---

### 5.2 Redis Cache Key Architecture

| Key Pattern | Data Structure | TTL | Purpose |
| :--- | :--- | :--- | :--- |
| `session:{token_hash}` | String / JSON | 24 Hours | Caches authenticated user identity and role to prevent PostgreSQL queries on high-frequency API calls. |
| `exam:{attempt_id}:timer` | Hash | Max Duration + 15m | Stores `start_epoch`, `duration_seconds`, and `paused_time` for authoritative time validation. |
| `exam:{attempt_id}:answers` | Hash (`qid -> answer`) | 24 Hours | High-speed autosave buffer where in-flight student choices are recorded in real-time. |
| `exam:{attempt_id}:violations` | Integer Counter | 24 Hours | Tracks counts of tab-switches and fullscreen exits recorded by proctoring events. |
| `paper:{paper_id}:meta` | String / JSON | 1 Hour | Caches published exam paper questions and structures for fast test loading. |

---

### 5.3 Cloudflare R2 Bucket Layout

Assets are segmented into distinct path hierarchies with private access controls and public CDN delivery for rendered images:

```
r2://examsimula-storage/
├── raw-documents/
│   ├── papers/{paper_id}/source.pdf       # Original uploaded question papers
│   └── notes/{resource_id}/handout.pdf    # Uploaded teacher notes
├── diagrams/
│   └── {paper_id}/
│       ├── q1_diag_a9f1.png               # High-resolution cropped diagram for Question 1
│       └── q14_diag_3c2d.png              # Cropped diagram for Question 14
└── branding/
    └── teachers/{user_id}/avatar.png      # Teacher profile photos and banners
```

---

## 6. Observability & Synthetic Health Monitoring

External synthetic health monitoring is orchestrated via **UptimeRobot**. It continuously monitors system availability and validates network routing across all service tiers.

```mermaid
flowchart TD
    UR["UptimeRobot Cloud Engine"]
    
    subgraph ProbeTargets["Synthetic HTTP Health Probes"]
        P1["auth-service<br/>GET /api/v1/health<br/>Checks: DB connectivity, OAuth service status"]
        P2["generator<br/>GET /health<br/>Checks: VLM API availability, R2 bucket connection, DB pool"]
        P3["exam-engine<br/>GET /health<br/>Checks: Redis ping, PostgreSQL pgx pool, Worker queue health"]
    end

    subgraph AlertDestinations["Incident Notification Channels"]
        SLACK["Slack / Discord Webhook"]
        EMAIL["DevOps Email Alerts"]
        SMS["Urgent SMS Escalation"]
    end

    UR -->|"Every 60s"| P1
    UR -->|"Every 60s"| P2
    UR -->|"Every 60s"| P3

    P1 -.->|"5xx Error / Timeout"| AlertDestinations
    P2 -.->|"5xx Error / Timeout"| AlertDestinations
    P3 -.->|"5xx Error / Timeout"| AlertDestinations
```

---

## 7. Security, Reliability & Failure Modes

| Potential Failure Point | System Defense & Mitigation Strategy |
| :--- | :--- |
| **VLM Rate Limit or Outage** | The `generator` service's adapter architecture implements automatic fallback from primary providers (e.g., Gemini) to alternate providers (e.g., Groq Llama Vision or Claude) with exponential backoff. |
| **Student Network Dropout during Live CBT** | The `exam-engine-fe` interface persists all responses locally in browser memory. Even if offline, students can continue answering questions; once connectivity resumes, the `useAutosave` hook drains the local sync queue to `exam-engine`. |
| **Redis Cache Node Restart** | Active exam attempts hold their baseline record in PostgreSQL; Redis writes can be reconstructed or flushed upon final submission fallback. |
| **Database Connection Exhaustion** | Both `exam-engine` (via Go `pgxpool`) and `auth-service` / `generator` (via SQLAlchemy connection pools) enforce strict connection ceilings and keep live test interactions off PostgreSQL until final submission. |
| **Tampered Test Timers** | The student client never dictates the exam clock. `exam-engine` computes elapsed time strictly using the server-side start timestamp stored in Redis and auto-submits tests that exceed the duration window + grace period. |
