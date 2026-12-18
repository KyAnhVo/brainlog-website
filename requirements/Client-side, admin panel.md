# Overview

The admin panel must including the following:
- `/login` - Login, redirect here if invalid session cookie or no cookie
- `/tracking` - Showing a table of all admin trackings, and a sort/filter table.  Initially runs the default search (server defaults for every query parameter).
- `/tracking/new` - Create a new tracking.
- `/tracking/$trackingId` - Shows details of  a tracking, including all of its statuses. Need a status updating section.

If the user role is `admin`, add the following:
- `/accounts` - For creating and deleting accounts. Admin also must be able to look at current
  workers and query workers (search by name, paginated table). See [Account list.md](Account%20list.md).
