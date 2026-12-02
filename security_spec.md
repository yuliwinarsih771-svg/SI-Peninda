# Security Specification — RaporSAS

## 1. Data Invariants
1. **Subject Ownership**: Every `subjectScores` document MUST reference an existing `studentId` and `subjectId` and store `teacherEmail` matching the assigned subject's `teacherEmail`.
2. **Teacher Isolation**: A subject teacher (`request.auth.token.email_verified == true`) can ONLY read and update `subjectScores` belonging to their assigned `teacherEmail`, and can ONLY update `['scores', 'updatedAt', 'updatedByUid']`.
3. **Admin / Wali Kelas Authority**: Only the bootstrapped admin (`yuliwinarsih771@guru.sma.belajar.id` with verified email) or users in `/admins/{uid}` can create/delete students, create/delete subjects, reassign `teacherEmail`, or modify `/settings/school`.
4. **No Unverified Emails**: Every read/write requires `request.auth != null && request.auth.token.email_verified == true`.
5. **Bounded Arrays & Strings**: `scores` list is capped at 20 items (`0..100`), `allowedTeacherEmails` and `enrolledSubjectIds` capped at 40 items, all string lengths strictly bounded.
6. **Temporal Integrity**: `updatedAt` MUST equal `request.time` on writes.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/students/stu-florean`.
2. Authenticated user with `email_verified: false` attempting to read `/subjects/mtk`.
3. Teacher A (`guru.fisika@school.id`) attempting to update `subjectScores/stu-florean__mtk`.
4. Teacher attempting to create a `subjectScores` doc with a forged `teacherEmail` not matching `/subjects/{subjectId}`.
5. Teacher attempting to add a ghost field `isApproved: true` during `subjectScores` update.
6. Teacher attempting to modify `studentId` or `subjectId` on an existing `subjectScores` doc.
7. Teacher attempting to create/delete a student in `/students/{studentId}`.
8. Teacher attempting to reassign `teacherEmail` in `/subjects/mtk`.
9. Teacher attempting to modify `/settings/school`.
10. Client sending `updatedAt` with a forged client timestamp instead of `request.time`.
11. Client sending an oversized 5,000-char document ID (`isValidId` guard).
12. Client sending `scores` array with > 20 elements or non-numeric element.
