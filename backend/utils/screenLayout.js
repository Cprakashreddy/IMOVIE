/**
 * Generates the cinema layout (Rows A-S with Balcony Q-S):
 * - Rows A to F (6 rows x 14 = 84 seats): Regular (Main Floor)
 * - Rows G to P (10 rows x 16 = 160 seats): Premium (Main Floor)
 * - Rows Q to S (3 rows x 16 = 48 seats): Recliner (Balcony)
 * Total = 292 seats
 */
export const create400SeatLayout = () => {
  const rows = [];
  const letters = 'ABCDEFGHIJKLMNOPQRS'.split('');

  for (let i = 0; i < letters.length; i++) {
    const rowLabel = letters[i];
    if (i <= 5) {
      // A - F: Regular (14 seats)
      rows.push({
        rowLabel,
        category: 'Regular',
        section: 'Main Floor',
        seatCount: 14,
        aislesAfter: [4, 10],
      });
    } else if (i <= 15) {
      // G - P: Premium (16 seats)
      rows.push({
        rowLabel,
        category: 'Premium',
        section: 'Main Floor',
        seatCount: 16,
        aislesAfter: [4, 12],
      });
    } else {
      // Q - S: Recliner Balcony (16 seats)
      rows.push({
        rowLabel,
        category: 'Recliner',
        section: 'Balcony',
        seatCount: 16,
        aislesAfter: [4, 12],
      });
    }
  }

  return rows;
};
