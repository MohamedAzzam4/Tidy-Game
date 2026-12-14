# EGM stage 8 · Intermediate architecture review

EGM 0.2.0 · 2026-12-13 · GPT-6.2 Sol High · fresh native contexts. Target [PLAN-reviewed.md](PLAN-reviewed.md), SHA-256 `ccb276be8d753074a3e7381e4ae5065d534fc83216bbc4034a29c11119d91741`. All line references are to that snapshot. See the consolidated report for dispositions.

Zoom-out reviewer completed. Reviewed lines 1–274 and the initial [architecture report](zoom_out_report.md), using the zoom-out standard and branch context. The uninterrupted flow kept the target fixed through all review stages. The following are findings on the original snapshot.

- **R1 Blocker · P02b/P02c, 132–142.** Earlier same-format tapes can fill a later cabinet before its pending stock is issued. An early cursor advance can strand the queue. Require a separate stock condition and a duplicate-format early-fill and reload fixture.
- **R2 Major · P03b/P05/G, 166, 203, 251–269.** A passive route cannot complete a job. P05 precedes hands and radio. Assign the first applicable phase for each check, keep regression coverage and run the complete matrix in P09.
- **R3 Major · P02b/P02c/P03b, 132–140, 166.** Give `createModel` sole authority for location and occupancy. Derive restocking from it and avoid keeping a second mutable inventory in `shop-job.ts`.
- **R4 Nit · P02b/P03b, 135, 169.** Reuse the support cell and stack logic in `worldgen.ts` and seated pose in `shop-view.ts`. Keep intake policy local.
