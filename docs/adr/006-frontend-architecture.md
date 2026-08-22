# ADR-006: Frontend Architecture

## Status

Accepted

Clarified by [ADR-008](008-canonical-models-api-contracts-snapshot-coherence.md) for generated API clients, generated runtime schemas, and decimal wire values.

## Context

Portfolio Decision Assistant requires a frontend application for authenticated users to interact with portfolio and broker-related functionality.

Expected frontend areas include:

- Authentication
- Portfolio dashboard
- Broker accounts
- Holdings and positions
- Historical portfolio performance
- Allocation analysis
- Alerts
- User settings

The application is primarily an authenticated interactive dashboard rather than a public content-oriented website.

The frontend and backend are separate deployables, as established in ADR-002.

The frontend architecture should therefore:

- Remain independent from backend implementation details
- Communicate with the backend through explicit API contracts
- Support complex interactive application state without unnecessary global state
- Support efficient server-state synchronization
- Provide runtime validation at external boundaries where appropriate
- Allow the UI to evolve through independently organized feature areas
- Support accessible light and dark themes
- Avoid unnecessary framework and architectural complexity
- Remain maintainable if the frontend team grows

The initial frontend will be developed by a single developer.

## Decision

The frontend will use:

- **React 19**
- **TypeScript**
- A client-side **Single Page Application (SPA)** architecture
- **TanStack Query** for remote/server state
- **Zustand** for genuinely shared client-side state
- React local state by default for component-local state
- **OpenAPI-generated TypeScript clients** for backend communication
- **Zod**, or equivalent generated runtime schemas, for runtime validation where appropriate
- **Tailwind CSS v4** as the default styling system
- Semantic design tokens implemented through CSS custom properties
- Light, dark, and system theme modes
- A modular feature-oriented frontend structure

Micro-frontends will not be part of the initial production architecture.

They will instead be evaluated later through an explicit architecture spike once the application contains sufficiently meaningful frontend modules to make the experiment representative.

The high-level frontend architecture is:

```text
React SPA
    |
    +--- Feature Modules
    |
    +--- Local UI State
    |        |
    |        v
    |     React State
    |
    +--- Shared Client State
    |        |
    |        v
    |     Zustand
    |
    +--- Server State
             |
             v
       TanStack Query
             |
             v
    Generated API Client
             |
             v
          REST API
```

## React 19

React 19 is selected as the frontend UI library.

Both React and Vue were considered technically capable of supporting the application's requirements.

Vue provides a strong developer experience, a simple component model, and a fine-grained reactivity system.

React is selected because it provides:

- A large and mature ecosystem
- Broad industry adoption
- Strong library and tooling availability
- Significant community support
- Existing development familiarity
- An opportunity to refresh previous React experience using the current React ecosystem and modern React patterns

The choice is not based on an assumption that React is inherently superior to Vue.

Both frameworks satisfy the technical requirements of the application.

React provides additional learning value for this project while maintaining strong relevance to the broader frontend engineering ecosystem.

Framework-specific concerns should remain localized where practical so that broader application architecture does not depend unnecessarily on React-specific implementation details.

## Single Page Application

The frontend will initially be implemented as a client-side SPA.

The application is primarily an authenticated dashboard and currently has no demonstrated requirement for:

- Search-engine-oriented rendering
- Public content pages requiring server-side rendering
- Server-rendered application routes
- React Server Components
- Framework-managed backend functionality

The backend already exists as a separate deployable application.

Introducing a full-stack framework solely to render the authenticated dashboard would add architectural coupling and complexity without solving a demonstrated requirement.

The initial deployment model is therefore:

```text
Browser
   |
   v
React SPA
   |
   v
REST API
   |
   v
Backend
```

Server-side rendering or a full-stack frontend framework may be reconsidered if future product requirements justify it.

## Frontend Module Structure

The frontend will be organized primarily around product and feature areas rather than technical file types.

Conceptually:

```text
src/
  features/
    portfolio/
    brokers/
    alerts/
    settings/

  shared/
  infrastructure/
  app/
```

The exact directory structure will evolve during implementation.

Feature modules should own functionality specific to their business area.

For example:

```text
features/
  portfolio/
    components/
    hooks/
    queries/
    schemas/
    models/
```

The architecture should avoid creating global shared abstractions prematurely.

Code should move into shared areas only when multiple features have a demonstrated need for the same abstraction.

## State Management Strategy

The frontend distinguishes between three broad categories of state:

```text
Component-local state
        |
        v
React state


Shared client state
        |
        v
Zustand


Remote / server state
        |
        v
TanStack Query
```

Different state categories should not be placed into a single global store merely for architectural uniformity.

## Local React State

React's built-in state mechanisms will be the default for state that belongs to a component or closely related component subtree.

Examples include:

- Modal visibility
- Temporary form state
- Local UI interactions
- Expanded or collapsed sections
- Component-specific selections

For example:

```tsx
const [isOpen, setIsOpen] = useState(false);
```

State should not be promoted into Zustand solely because a global store is available.

The guiding principle is:

> Keep state as local as practical and promote it only when its ownership genuinely becomes shared.

## Zustand

Zustand will be used for shared client-side state that must be accessed across otherwise distant parts of the UI.

Potential examples include:

- Selected portfolio context
- Shared dashboard preferences
- Cross-feature UI state
- Application-level client preferences where persistence elsewhere is unnecessary

Conceptually:

```text
React Component
       |
       v
Zustand selector
       |
       v
Shared Client Store
```

Zustand is preferred over Redux for this application because the current requirements do not justify the additional architectural ceremony of a centralized Redux-style action and reducer model.

Redux remains a valid architecture for applications whose state complexity and organizational requirements justify it.

The decision not to use Redux should not be interpreted as a general rejection of Redux.

## TanStack Query and Server State

Data obtained from the backend will generally be treated as server state rather than copied into Zustand.

Examples include:

- Portfolios
- Positions
- Transactions
- Historical snapshots
- Broker accounts
- Alerts stored by the backend

The expected flow is:

```text
React Component
       |
       v
TanStack Query
       |
       v
Generated API Client
       |
       v
Backend API
```

TanStack Query will be responsible for concerns such as:

- Query lifecycle
- Caching
- Refetching
- Loading states
- Error states
- Request deduplication
- Mutation lifecycle
- Cache invalidation

Server data should not be duplicated into a global client store without a concrete reason.

This avoids maintaining multiple competing representations of the same remote state.

## OpenAPI-Generated API Client

As established in ADR-002, communication between frontend and backend will use REST with an OpenAPI contract.

The frontend should consume a generated TypeScript client rather than manually reproducing backend API types.

Conceptually:

```text
Backend API
     |
     v
OpenAPI Specification
     |
     v
Client Generation
     |
     v
TypeScript API Client
     |
     v
Frontend
```

This provides compile-time type safety while maintaining the frontend/backend deployment boundary.

The frontend must not import backend implementation types directly.

The API contract, rather than backend source code, defines the integration boundary.

## Runtime Validation

TypeScript provides compile-time type checking but does not guarantee that data received at runtime conforms to those types.

Runtime schema validation may therefore be applied at external or otherwise untrusted boundaries.

Zod is the preferred runtime schema library unless the selected OpenAPI tooling provides an equivalent generated validation mechanism.

Conceptually:

```text
External JSON
     |
     v
Runtime Schema Validation
     |
     v
Trusted Typed Data
```

Runtime validation should be used where it provides meaningful protection and should not be duplicated mechanically throughout internal application code.

Where possible, OpenAPI generation and runtime validation should work together rather than maintaining independent manually synchronized schemas.

## Styling

Tailwind CSS v4 will be the default styling system.

The primary goals are:

- Rapid UI development
- Consistent styling primitives
- Limited runtime styling overhead
- Straightforward responsive design
- Integration with semantic design tokens
- Reduced coupling between styling and component runtime behavior

Runtime CSS-in-JS libraries will not be introduced without a demonstrated requirement.

This does not prohibit plain CSS.

Plain CSS may be used when it provides a clearer or more maintainable solution than utility classes.

The guiding principle is:

> Tailwind is the default styling mechanism, not a restriction against appropriate use of CSS.

## Theming and Design Tokens

Light and dark themes will be supported from the initial implementation.

The application will support:

```text
System
Light
Dark
```

`System` will be the default and should follow the user's operating-system preference through `prefers-color-scheme`.

Components should not generally depend on hard-coded theme-specific colors.

For example, application components should avoid treating values such as:

```text
white
black
gray-900
```

as semantic UI concepts.

Instead, the application will define semantic design tokens such as:

```text
background
foreground
card
card-foreground
border
muted
primary
danger
success
```

The architecture is:

```text
Theme
   |
   v
Semantic Design Tokens
   |
   v
CSS Custom Properties
   |
   v
Tailwind Utilities
   |
   v
Components
```

A component should therefore express intent:

```text
background: card
text: card-foreground
```

rather than knowing whether the current theme is light or dark.

Theme preference may initially be stored locally in the browser.

If cross-device user preferences become a product requirement, theme preference may later become application-owned persisted user data.

## Accessibility

The frontend should treat accessibility as a baseline engineering requirement rather than a later styling enhancement.

Both light and dark themes must maintain appropriate contrast.

Interactive components should support appropriate:

- Keyboard interaction
- Focus behavior
- Semantic HTML
- Accessible naming
- ARIA usage where native semantics are insufficient

Theme implementation must not rely solely on visual color differences to communicate important financial or application state.

## Micro-Frontends

Micro-frontends were considered for the frontend architecture.

A possible future topology could be:

```text
Application Shell
      |
      +--- Portfolio MFE
      |
      +--- Broker Accounts MFE
      |
      +--- Alerts MFE
      |
      +--- Settings MFE
```

Micro-frontends can provide meaningful benefits when frontend development is distributed across independently operating teams.

Potential benefits include:

- Independent deployments
- Independent release cycles
- Explicit team ownership
- Reduced coordination between large frontend teams
- Independent evolution of product areas
- Potential failure isolation

However, these benefits primarily address organizational and deployment scaling problems.

The initial application has:

- One frontend developer
- One product
- One release process
- No requirement for independent feature deployments
- No independently owned frontend teams

Introducing micro-frontends now would therefore add complexity involving:

- Application shell architecture
- Routing coordination
- Authentication sharing
- Shared dependencies
- Design-system distribution
- Cross-application communication
- State sharing
- Version compatibility
- Build configuration
- Deployment coordination

without solving an existing problem.

The initial frontend will therefore remain a single modular SPA.

## Micro-Frontend Architecture Spike

Micro-frontends remain an explicit learning and architectural evaluation goal for the project.

Once the application contains sufficiently developed and meaningful feature modules, a separate architecture spike will evaluate extracting one suitable feature into an independently built frontend.

A likely candidate is the Alerts feature.

For example:

```text
Production Architecture

React SPA
├── Portfolio
├── Brokers
├── Alerts
└── Settings
```

The experimental architecture may become:

```text
Micro-Frontend Spike

Application Shell
├── Portfolio
├── Brokers
├── Settings
└── Alerts MFE
```

The spike should investigate practical micro-frontend concerns including:

- Module Federation or an equivalent composition mechanism
- Independent builds
- Independent deployment
- Shell-to-micro-frontend contracts
- Routing integration
- Authentication and authorization sharing
- Shared React dependencies
- Design-system sharing
- Communication between frontend applications
- Shared versus isolated state
- Version compatibility
- Failure handling and isolation
- Local development experience
- Operational and deployment complexity

The goal of the spike is not to force migration to micro-frontends.

Its purpose is to gain practical experience and evaluate the architecture against a concrete application rather than introducing distributed frontend complexity prematurely.

The outcome should be documented separately.

If the experiment demonstrates a real organizational or deployment benefit in the future, adoption may be reconsidered through a new ADR.

Otherwise, the modular SPA remains the production architecture.

## Alternatives Considered

### Vue

Vue was considered a strong alternative.

It provides:

- A simple and productive component model
- Fine-grained reactivity
- Strong TypeScript support
- Mature routing and state-management ecosystems
- Excellent developer experience

Vue could satisfy the technical requirements of this application.

React was selected primarily because it provides additional learning value by refreshing previous React experience against the current ecosystem while maintaining broad industry relevance.

This decision may be reconsidered if React-specific complexity materially reduces development productivity without providing compensating benefits.

### Next.js or Another Full-Stack React Framework

A full-stack React framework could provide:

- Server-side rendering
- Server components
- Integrated routing
- Backend-for-frontend functionality
- Server actions
- Static generation

These capabilities are valuable when application requirements justify them.

The current application is an authenticated dashboard with an explicitly separate backend and no demonstrated SEO or server-rendering requirement.

A full-stack framework would therefore introduce additional architectural concepts and frontend/backend coupling without solving an existing problem.

### Redux

Redux and Redux Toolkit provide mature, explicit state-management patterns and strong developer tooling.

They are particularly useful when applications benefit from centralized event-driven state transitions and predictable global state management.

The current application does not demonstrate a requirement for this level of centralized client-state architecture.

Zustand provides sufficient shared client-state functionality with lower initial complexity.

### Jotai

Jotai provides an atomic state-management model with fine-grained subscriptions and composable derived state.

It is a strong alternative when client state naturally decomposes into many small, independently composed state units.

The expected shared client state in this application is currently limited and relatively straightforward.

Zustand provides a simpler store-oriented model for the expected requirements.

### CSS-in-JS

Runtime CSS-in-JS solutions provide strong component encapsulation, dynamic styling, and theming capabilities.

However, the current requirements do not justify introducing an additional runtime styling abstraction.

Tailwind CSS combined with CSS custom properties and semantic design tokens provides sufficient styling and theming capabilities with less runtime coupling.

### Micro-Frontends

Micro-frontends provide meaningful benefits for independently owned frontend applications and large organizations requiring independent deployment and release cycles.

Those organizational requirements do not currently exist.

Micro-frontends are therefore rejected for the initial production architecture but retained as an explicit future architecture spike and learning objective.

## Trade-offs

The selected frontend architecture prioritizes:

- Development simplicity
- Explicit frontend/backend separation
- Modern React experience
- Clear separation between local, shared client, and server state
- Type-safe API integration
- Runtime validation at meaningful boundaries
- Modular feature ownership
- Styling consistency
- Accessible theming
- Low initial architectural complexity

In exchange, the application does not initially receive:

- Server-side rendering
- React Server Component architecture
- Independent frontend deployments
- Micro-frontend isolation
- Centralized Redux-style state transitions
- Runtime CSS-in-JS capabilities

These capabilities may be introduced later if concrete requirements justify their cost.

## Consequences

The frontend will be implemented as a React 19 TypeScript SPA.

Feature-oriented modular organization will be preferred over organization based primarily on technical file types.

React state will be the default for component-local state.

Zustand will be used only for genuinely shared client state.

TanStack Query will own remote/server state and its caching lifecycle.

Server data should not normally be duplicated into Zustand.

Frontend/backend integration will use the OpenAPI-generated TypeScript client established in ADR-002.

Runtime validation will use Zod or an equivalent generated schema mechanism where validation at runtime provides meaningful value.

Tailwind CSS v4 will be the default styling system.

Plain CSS remains available when it provides a clearer implementation.

The UI will support system, light, and dark themes from the initial implementation.

Components should consume semantic design tokens rather than hard-coded theme-specific colors.

Accessibility, including keyboard interaction and appropriate theme contrast, is a baseline frontend requirement.

The initial production application will remain a single modular SPA.

Micro-frontends will not be introduced until organizational or deployment requirements justify them.

A separate micro-frontend architecture spike will be performed after the application contains sufficiently mature feature modules, allowing practical evaluation of the architecture without imposing its complexity on the initial production system.

The results of that experiment may lead to a future ADR if micro-frontends become justified.
