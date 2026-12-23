// intake permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const intakePermissions = {
  saveHandoverCard: permission('intake.handoverCard.save', {
    description:
      'Save the Handover Card draft of a project: Annex B content and the §6 items it covers (SOP-DEL-01 §5 step 2)',
    roles: ['sales', 'director'],
  }),
  submitHandoverCard: permission('intake.handoverCard.submit', {
    description:
      'Submit the Handover Card for intake review; refused while a §6 item is missing (SOP-DEL-01 §5 step 3)',
    roles: ['sales', 'director'],
  }),
  authoriseConditionalStart: permission('intake.conditionalStart.authorise', {
    description:
      'Authorise Delivery to start before acceptance, naming the missing items and a deadline (SOP-DEL-01 §9)',
    roles: ['sponsor'],
  }),
  decideIntake: permission('intake.review.decide', {
    description:
      'Record the intake review decision: accepted, accepted with conditions or returned (SOP-DEL-01 §8)',
    roles: ['director'],
  }),
  intakeRegister: permission('intake.register.read', {
    description:
      "Intake Register: each project's submissions, decision, working days to acceptance and returns (SOP-DEL-01 §12)",
    roles: ['director', 'sponsor', 'management'],
  }),
  expireConditions: permission('intake.conditions.expire', {
    description:
      'Mark intake conditions past their deadline as expired, for the alert to Sales owner and Delivery Director (E2 AC3)',
    roles: ['system'],
  }),
  setHandoverNeeded: permission('intake.handover.setNeeded', {
    description:
      "Switch the handover off or on for a client's whole market, with a reason; a person only (D-71)",
    roles: ['director', 'sponsor'],
  }),
  handoverNeeded: permission('intake.handoverNeeded.read', {
    description: "See whether a project's market uses the handover (D-71)",
    roles: ['sales', 'director', 'pm', 'sponsor', 'management'],
  }),
  handoverCard: permission('intake.handoverCard.read', {
    description:
      "See a project's current Handover Card: status, package, items, gaps, decision and conditions (E2)",
    roles: ['sales', 'director', 'pm', 'sponsor', 'management'],
  }),
  raiseDispute: permission('intake.dispute.raise', {
    description:
      'Dispute a Returned intake decision: the sponsor decides within 2 working days; work does not start meanwhile (SOP-DEL-01 §9)',
    roles: ['sales'],
  }),
  decideDispute: permission('intake.dispute.decide', {
    description:
      'Decide an intake dispute: uphold the return, or overturn it so the Delivery Director reviews the card again (SOP-DEL-01 §9)',
    roles: ['sponsor'],
  }),
  addRestrictedNote: permission('intake.restrictedNote.add', {
    description:
      'Record a restricted note (group F: verbal commitment, concession, relationship, history) on a project; only its Sales owner, its PM, a director or the sponsor, whatever the role (D-28)',
    roles: ['sales', 'pm', 'director', 'sponsor'],
  }),
  archiveRestrictedNote: permission('intake.restrictedNote.archive', {
    description: 'Archive an obsolete restricted note; notes are never edited (D-28)',
    roles: ['sales', 'pm', 'director', 'sponsor'],
  }),
  restrictedNotes: permission('intake.restrictedNotes.read', {
    description:
      "Read a project's restricted notes; only its Sales owner, its PM, a director or the sponsor (D-28). Never copy them into the card, a comment or anything a client may see.",
    roles: ['sales', 'pm', 'director', 'sponsor'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};
