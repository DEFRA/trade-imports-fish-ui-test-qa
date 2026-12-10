@inspector
Feature: Inspector dashboard access and port scoping

  Scenario: Opening the dashboard directly without a session does not expose notification data
    When I request the inspector dashboard directly without a session
    Then the response redirects to sign-in without showing the dashboard or notification data

  Scenario Outline: Dashboard results and counts are scoped to the signed-in port
    Given I am signed in to the inspector service as "<user>"
    Then the dashboard identifies me as "<user>" from "<organisation>"
    And all results in the "Active" tab are displayed
    When I select the "Completed" tab
    Then all results in the "Completed" tab are displayed
    When I select the "Active" tab
    And I search the "Active" tab for "<own reference>"
    Then the "Active" tab shows only notification "<own reference>"
    And the "Active" result status shows "Showing 1 result"
    When I search the "Active" tab for "<other port reference>"
    Then the "Active" tab shows no matching notifications
    And the "Active" result status shows "Showing 0 results"

    Examples:
      | user                  | organisation                             | own reference     | other port reference |
      | Aren Valtoris-Okafor  | Port of Felixstowe Port Health Authority | GB-IUU-2026-11002 | GB-IUU-2026-21001     |
      | Sefa Quillan-Mirabeau | Port of Dover Port Health Authority      | GB-IUU-2026-21001 | GB-IUU-2026-11002     |
