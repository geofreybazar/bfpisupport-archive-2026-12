# Usability test: first-time ticket submission (SC-001, T174)

|               |                                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Criterion** | SC-001: a first-time requester submits a complete ticket with an attachment in under 3 minutes, without help, with at least 5 representative personnel |
| **Journey**   | [J1 Requester reports a problem](../ux/user-journeys.md) (screens S01 → S03 → confirmation)                                                            |
| **Status**    | Protocol ready. **Sessions not yet run.** Results in §6 are empty until they are                                                                       |
| **Updated**   | 2026-12-04                                                                                                                                             |

## 1. Pass criteria

SC-001 passes when **all** of these hold:

1. At least **5** participants complete the task.
2. **Every** participant who completes it does so in **under 3:00** (the timing rule in §4).
3. **No** participant needs help. One assist (§4) on any participant fails the session for SC-001.
4. Every submitted ticket is **complete**: category, system (or "I'm not sure"), subject, description,
   and at least one attachment that passed the scan.

If a participant fails, record why in §6. If the cause is the design, log a finding (§7), fix it,
and run that slot again with a **new** participant (a repeat participant is no longer first-time).

## 2. Participants

- **At least 5**, and none of them has seen iSUPPORT before, including the prototype or a demo.
- Mix: at least one from a **fire station**, one from a **district/provincial office**, one from a
  **regional office**, and one **non-technical** admin/clerk. At least one uses a **phone** (§3).
- Not ICT staff or anyone on the project team.
- Each has an iSUPPORT requester account in their real office, created beforehand by the admin,
  with the password already set. Signing in is not timed (§4), but must work before the session.

## 3. Setup

- **Environment:** the staging or production-candidate build, not a dev server. The virus scanner
  (clamd) must be on, so the attachment is checked as it will be in production.
- **Devices:** the participant's own usual work device where possible: a station laptop, or a phone
  (at least one participant, at 360–414 px width). Note the device and browser in §6.
- **Test file:** a screenshot (PNG or JPG, under 10 MB) placed on the device's desktop or in its
  gallery before the session, named `error-screenshot.png`. Finding the file is part of the task.
- **Recording:** a stopwatch, plus screen recording if the participant agrees (written consent;
  recordings are deleted after the findings are written up, per the PIA).
- **Facilitator script:** read §4 word for word. The note-taker is a second person, if available.

## 4. Task and timing

**Read to the participant:**

> "We are testing the system, not you. Please think aloud as you go. I can't help you during the task,
> so do what you would do if you were alone at your desk.
>
> You are signed in to iSUPPORT. This morning FIIS showed an error when you tried to save an incident
> report. You took a screenshot of it; it is on your desktop [or in your gallery] as
> `error-screenshot.png`. Report the problem to ICT support, and include the screenshot. Tell me when you
> are done."

**Timing:**

- **Start** when the participant is on their dashboard, already signed in, and you finish reading.
- **Stop** when the confirmation page with the reference number (`ISP-YYYY-NNNNNN`) appears.
- Time spent waiting for the virus scan counts. Time lost to an outage or a network failure does not;
  record it and either pause the clock or run the slot again.

**What counts as help (an assist):** the facilitator pointing, explaining a field, answering "where
is…?" or "what do I put here?", or touching the device. Answer questions with "What would you do if I
were not here?" A participant who gives up, or asks the same thing twice after that answer, has
**not completed** the task.

**Afterwards (not timed):**

1. Ask: "Was anything confusing or slow?" and "Was it clear what happens next?"
2. **SEQ:** "Overall, how easy or hard was this task?" on a scale of 1 (very hard) to 7 (very easy).
3. Check the ticket in the admin view: are all fields from §1 rule 4 present, and is the category one the
   participant meant? A wrong category is a finding, not a failure.

## 5. What to watch for

These are the UX risks recorded for J1. Note any that appear.

- Hesitating over which **category** fits, or picking the wrong one.
- Not finding the **system** in the combobox, or not noticing "I'm not sure".
- Missing the **attachment** area, or the privacy notice above it, or a type/size error.
- Pressing **Submit** before the scan finishes, or a validation message they can't place.
- Not noticing the **reference number** on the confirmation page.

## 6. Results

Fill in one row per session. Time as m:ss.

| #   | Date | Office type | Device / browser | Time | Completed | Assists | SEQ (1–7) | Ticket ref | Notes |
| --- | ---- | ----------- | ---------------- | ---- | --------- | ------- | --------- | ---------- | ----- |
| 1   |      |             |                  |      |           |         |           |            |       |
| 2   |      |             |                  |      |           |         |           |            |       |
| 3   |      |             |                  |      |           |         |           |            |       |
| 4   |      |             |                  |      |           |         |           |            |       |
| 5   |      |             |                  |      |           |         |           |            |       |

**Summary:** completed __ / __ · longest time __ · median time __ · assists __ · median SEQ __

**SC-001 verdict:** ☐ Pass ☐ Fail. Signed by the facilitator ______ and the PO ______, on ______.

## 7. Findings

Severity: **Blocker** (stopped or misled a participant, or caused an assist), **Major** (slowed
several participants by more than 20 s), **Minor** (a comment or a small hesitation).

| ID  | Session(s) | Severity | Finding | Fix (commit / task) | Status |
| --- | ---------- | -------- | ------- | ------------------- | ------ |
|     |            |          |         |                     |        |

All Blockers must be fixed, and their slot rerun with a new participant, before SC-001 is signed.
