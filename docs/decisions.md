## phase-0 decision
 had to generalize the validator so it can validate diffrent types of request 

 made the connection safety to the db so it retry on fails and the app wont if it doesnt 
 

 ## update coursee
 the update course get the course first with getCourseById function  to check if it exist then run the condition to check if the user of matches the id of the instructor of the course so it manages permisson to avoid ppl passing the id of courses and edit it

## Public reference endpoints (`GET /categories`, `GET /grade-levels`, `GET /terms`)
- **Why they exist:** Seeded lookup tables whose DB IDs (`categoryId`, `gradeLevelId`, `termId`) are required by frontend forms when creating workspaces, courses, and packages. Serving them from the backend keeps Arabic/English labels, sort order, and IDs in one source of truth.
- **Structure:** Grouped into a single cohesive module (`src/routes/reference.ts` + `src/services/reference.service.ts`) instead of 3 separate tiny route/service pairs. Mounted publicly in `app.ts` without `requireAuth`.
- **Query rules:** Read-only (`GET` only), explicit column selection (no `.select()`), deterministic `orderBy(asc(...))` (`categories.id`, `gradeLevels.order`, `terms.order`).
- **Deferred intentionally:** No pagination (tiny bounded lookup tables) and no caching layer until profiling shows a real need.