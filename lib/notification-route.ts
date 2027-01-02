/**
 * Which screen a tapped notification opens (#990), by the `type` the sender
 * puts in its data (convex/ and lib/swipes-reminder.ts). Null leaves the app
 * where it is: for types a newer server sends, and for `partner_linked`, whose
 * "You're linked" flow opens by itself over any screen (PartnerLinkedHost).
 */
export function notificationRoute(type: unknown) {
  switch (type) {
    case 'match':
    case 'proposal':
    case 'proposal_replaced':
    case 'proposal_accepted':
    case 'proposal_declined':
    case 'chosen_cleared':
      return '/(tabs)/matches' as const;
    case 'partner_nudge':
    case 'swipes_back':
      return '/(tabs)/explore' as const;
    default:
      return null;
  }
}
