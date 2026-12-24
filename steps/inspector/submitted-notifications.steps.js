import { createBdd } from 'playwright-bdd'
import { test } from '#fixtures'

const { Given } = createBdd(test)

// For scenarios that check the dashboard as a whole rather than one named consignment.
// references is a comma-separated list such as "{grimsby}, {grimsbyMulti}"
Given(
  'the consignments {string} have been submitted',
  async ({ consignments }, references) => {
    await consignments.resolve(references)
  }
)
