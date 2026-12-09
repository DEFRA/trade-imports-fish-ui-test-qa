@inspector
Feature: Inspector dashboard access and port scoping

  Scenario: Opening the dashboard directly without a session does not expose notification data
    When I request the inspector dashboard directly without a session
    Then the response redirects to sign-in without showing the dashboard or notification data

  Scenario Outline: Dashboard results and counts are scoped to the signed-in port
    Given I am signed in to the inspector service as "<user>"
    Then the dashboard identifies me as "<user>" from "<organisation>"
    And the unfiltered dashboard shows the seeded counts for <active> Active and <completed> Completed notifications
    And the dashboard shows <awaiting> on the "Awaiting inspection" summary card
    And the dashboard shows <in progress> on the "In progress" summary card
    And the dashboard shows <mismatches> on the "Mismatches flagged" summary card
    And all batches in the "Active" tab show only the seeded "<port>" notifications
    When I select the "Completed" tab
    Then all batches in the "Completed" tab show only the seeded "<port>" notifications
    And the "Completed" result status shows "Showing <completed> results"
    When I select the "Active" tab
    And I search the "Active" tab for "<own reference>"
    Then the "Active" tab shows only notification "<own reference>"
    And the "Active" result status shows "Showing 1 result"
    When I search the "Active" tab for "<other port reference>"
    Then the "Active" tab shows no matching notifications
    And the "Active" result status shows "Showing 0 results"

    Examples:
      | user                  | organisation                             | port       | own reference     | other port reference | active | completed | awaiting | in progress | mismatches |
      | Aren Valtoris-Okafor  | Port of Felixstowe Port Health Authority | Felixstowe | GB-IUU-2026-11002 | GB-IUU-2026-21001     | 38     | 4         | 18       | 10          | 9          |
      | Sefa Quillan-Mirabeau | Port of Dover Port Health Authority      | Dover      | GB-IUU-2026-21001 | GB-IUU-2026-11002     | 38     | 4         | 17       | 11          | 0          |
