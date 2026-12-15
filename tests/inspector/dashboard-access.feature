@inspector
Feature: Inspector dashboard access and port scoping

  Scenario: Opening the dashboard directly without a session does not expose notification data
    When I request the inspector dashboard directly without a session
    Then the response redirects to sign-in without showing the dashboard or notification data

  Scenario Outline: Dashboard results and counts are scoped to the signed-in port
    Given I am signed in to the inspector service as "<user>"
    Then the dashboard identifies me as "<user>" from "<organisation>"
    And the dashboard shows <awaiting> on the "Awaiting inspection" summary card
    And the dashboard shows <in progress> on the "In progress" summary card
    And the dashboard shows <mismatches> on the "Mismatches flagged" summary card
    And the "Active" tab shows all <active> seeded results with reference prefixes "<prefixes>"
    When I select the "Completed" tab
    Then the "Completed" tab shows all <completed> seeded results with reference prefixes "<prefixes>"
    When I select the "Active" tab
    And I search the "Active" tab for "<own reference>"
    Then the "Active" tab shows only notification "<own reference>"
    And the "Active" result status shows "Showing 1 result"
    When I search the "Active" tab for "<other port reference>"
    Then the "Active" tab shows no matching notifications
    And the "Active" result status shows "Showing 0 results"

    Examples:
      | user                  | organisation                             | own reference    | other port reference | prefixes                   | active | completed | awaiting | in progress | mismatches |
      | Aren Valtoris-Okafor  | Port of Felixstowe Port Health Authority | GB-IUU-2026-11002 | GB-IUU-2026-21001     | GB-IUU-2026-10,GB-IUU-2026-11 | 38     | 4         | 18       | 10          | 9          |
      | Sefa Quillan-Mirabeau | Port of Dover Port Health Authority      | GB-IUU-2026-21001 | GB-IUU-2026-11002     | GB-IUU-2026-21              | 38     | 4         | 17       | 11          | 0          |
