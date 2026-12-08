# ORVBA Low-Fidelity Wireframes

These are implementation-derived layout maps for the current desktop-first portals and their responsive behavior. They are not approved visual designs or pixel specifications. See the screenshots under [`report_assets/`](report_assets/) for captured interface examples.

## Public landing / role entry

```text
DESKTOP 1440 px
+--------------------------------------------------------------------+
| ORVBA brand       User | Mechanic | Admin | Workspace | API Docs   |
+--------------------------------------------------------------------+
| Stuck on the road? Instant assistance nearby.                      |
| [Create an account] [Sign in]                                      |
+---------------------------+------------------+---------------------+
| Vehicle owner portal      | Mechanic portal  | Administrator      |
| Request help / find a pro | Accept and serve | Manage operations  |
+---------------------------+------------------+---------------------+

MOBILE 375 px
+-----------------------------+
| ORVBA                 [Menu]|
+-----------------------------+
| Stuck on the road?          |
| Instant assistance nearby. |
| [Create an account]         |
| [Sign in]                   |
+-----------------------------+
| Vehicle owner portal        |
| Mechanic portal             |
| Administrator               |
+-----------------------------+
```

## Vehicle owner portal

```text
DESKTOP
+--------------------------------------------------------------------+
| Header / account / notifications                                   |
+----------------------------+---------------------------------------+
| Find a mechanic            | Create a request                      |
| [Search] [Category] [Sort] | [Issue] [Location] [Urgency]           |
| Provider results + pages   | [Direct / Broadcast] [Radius] [Photo]  |
+----------------------------+---------------------------------------+
| Request history / status / request chat / invoice & payment state  |
+--------------------------------------------------------------------+

MOBILE
+-----------------------------+
| Header / menu               |
+-----------------------------+
| Find provider               |
| [Search] [Category]         |
| Provider cards + pages      |
+-----------------------------+
| New request form            |
| [Issue] [Location] [Urgency]|
| [Direct / Broadcast]        |
+-----------------------------+
| Request history / chat      |
+-----------------------------+
```

## Mechanic portal

```text
DESKTOP
+--------------------------------------------------------------------+
| Header / availability / notifications                              |
+----------------------------+---------------------------------------+
| Nearby broadcast feed      | Assigned work                         |
| Filters + paginated offers | Status / customer / location           |
| [Accept] [Dismiss]         | Chat / update status / invoice         |
+----------------------------+---------------------------------------+

MOBILE
+-----------------------------+
| Header / availability       |
+-----------------------------+
| Broadcast offers            |
| Offer card [Accept]         |
| [Dismiss]                   |
+-----------------------------+
| Assigned requests           |
| Status / chat / invoice     |
+-----------------------------+
```

## Administrator portal

```text
DESKTOP
+--------------------------------------------------------------------+
| Header / admin session / notifications                             |
+--------------------------------------------------------------------+
| KPI cards: users | mechanics | requests | payments                 |
| Charts: request status and urgency                                 |
+----------------------------+---------------------------------------+
| Mechanics: search/status    | Requests: type/status/search          |
| approve / block             | paginated operational table           |
+----------------------------+---------------------------------------+
| Users | Feedback | Categories | Payments | Jobs                     |
+--------------------------------------------------------------------+

MOBILE
+-----------------------------+
| Header / menu               |
+-----------------------------+
| KPI cards (stacked)         |
| Charts (responsive)         |
+-----------------------------+
| Mechanics filter + cards    |
| Requests filter + cards     |
| Users / Feedback / Jobs     |
+-----------------------------+
```

The exact field set, interaction states, keyboard behavior, and mobile layouts must be verified against the running UI before treating these wireframes as acceptance criteria. The current source provides visible focus styling and responsive breakpoints, but no automated viewport or WCAG audit is recorded.
