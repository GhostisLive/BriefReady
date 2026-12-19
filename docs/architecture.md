# BriefReady architecture

## Request and review journey

```mermaid
flowchart TD
    U[Guest or signed-in reviewer] --> W[Next.js workspace]
    W -->|Opt in as guest| T[(Tab session storage)]
    T -->|Explicit restore| W
    W -->|Offline example or manual draft| R[Review and edit]
    W -->|Live request| A[POST /api/analyse]
    A --> L[Validate input and check local rules before live quota]
    L -->|Recognised simple list| V[Validate evidence and scope]
    L -->|Other requests| C{Same session and request on this worker?}
    C -->|Cached or in progress| R
    C -->|New request| Q[Reserve session and global capacity]
    Q -->|Cloud| P[(Supabase shared limits)]
    P -->|Allowed| G[Groq extraction and review]
    Q -->|Standalone allowed| G
    P -->|Limited| F
    G --> V
    G -->|Initial extraction unavailable| F[Retry or draft manually]
    G -->|Review timeout| H[Mark confirmations unclear] --> V
    F --> W
    V --> R
    R --> D[Decisions and revision impact]
    D --> R
    R --> X[Brief, questions and reviewed checklist]
    W -->|Sign in or save history| B[Account API]
    B -->|Cloud mode| S[Supabase Auth and Postgres]
    B -->|Local mode| Q[(SQLite)]
```

Live analysis sends the supplied request to Groq unless it matches the local feature-list rule. The browser receives source-linked findings. Accepting or reopening a reply recalculates blockers and checklist eligibility. A dependency path can reopen several decisions. Reviewers can remove proposed links before submission.

Guest recovery uses sessionStorage for the request, project state, selection and edited brief. It is opt-in, limited to the browser session and unsuitable for sensitive data on shared devices. A new project clears the active recovery copy. Closing a tab may be reversible through browser session restore.

## Cloud identity and storage

```mermaid
erDiagram
    AUTH_USERS ||--o| BRIEFREADY_PROFILES : owns
    AUTH_USERS ||--o{ BRIEFREADY_REQUESTS : submits
    AUTH_USERS ||--o{ BRIEFREADY_VERSIONS : saves
    AUTH_USERS ||--o{ BRIEFREADY_DELETED : marks
    AUTH_USERS {
        uuid id PK
    }
    BRIEFREADY_PROFILES {
        uuid owner PK,FK
        text username UK
    }
    BRIEFREADY_REQUESTS {
        bigint id PK
        uuid owner FK
        text body
        bigint created
    }
    BRIEFREADY_VERSIONS {
        bigint id PK
        uuid owner FK
        uuid project
        uuid revision
        jsonb body
    }
    BRIEFREADY_DELETED {
        uuid owner PK,FK
        uuid project PK
    }
```

Each project is identified by its owner and project UUID. The database enforces uniqueness on owner plus revision. The version body contains the snapshot, including the draft, decisions, and reply history. Original requests are separate records. Removing a project deletes its versions and adds a marker that prevents late saves from restoring them.

The write function obtains the owner from the authenticated session, serializes writes for that project and checks deletion markers. Row policies restrict reads. No client role has direct access to deletion markers. Auth user deletion cascades to owned records. See the [migration](../supabase/migrations/20261218061912_briefready_history.sql) for exact grants and constraints.

## Authentication

```mermaid
sequenceDiagram
    participant Browser
    participant App as Next.js account API
    participant Auth as Supabase Auth
    Browser->>App: Request password recovery
    App->>Auth: Request email with configured return URL
    App-->>Browser: Store PKCE verifier in browser cookie
    Auth-->>Browser: User opens emailed recovery link
    Browser->>App: Submit recovery code and new password
    App->>Auth: Exchange code with verifier
    Auth-->>App: Recovery session
    App->>Auth: Update password and request global sign-out
    App-->>Browser: Prompt for fresh sign-in
```

The login session is refreshed by the Next.js proxy. The account API verifies identity on protected operations. The reset form also supports emailed one-time codes. [Cloud setup](cloud-release.md) describes deployment settings and tests.
