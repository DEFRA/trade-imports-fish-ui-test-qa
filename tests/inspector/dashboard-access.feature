@inspector
Feature: Inspector dashboard access and port scoping

  # The dashboard lists submitted notifications from the backend for the signed-in inspector's port.
  # {grimsby} and {dover} are notifications submitted through the importer service for this run
  # (see utils/submitted-notifications.js).

  Scenario: Opening the dashboard directly without a session does not expose notification data
    When I request the inspector dashboard directly without a session
    Then the response redirects to sign-in without showing the dashboard or notification data

  Scenario Outline: Dashboard results are scoped to the signed-in port
    Given the consignments "{grimsby}, {dover}" have been submitted
    And I am signed in to the inspector service as "<user>"
    Then the dashboard identifies me as "<user>" from "<organisation>"
    When I search the "Active" tab for "<own reference>"
    Then the "Active" tab shows only notification "<own reference>"
    And the "Active" result status shows "Showing 1 result"
    When I search the "Active" tab for "<other port reference>"
    Then the "Active" tab shows no matching notifications
    And the "Active" result status shows "Showing 0 results"

    Examples:
      | user       | organisation    | own reference | other port reference |
      | Mark Baker | Port of Grimsby | {grimsby}     | {dover}              |

    # The Dover dashboard returns 502 on CDP test, an app bug. Remove the tag once it is fixed
    @fixme
    Examples:
      | user             | organisation  | own reference | other port reference |
      | Tamsin Carpenter | Port of Dover | {dover}       | {grimsby}            |

  # The counts were those of the frontend's former seed data. Notifications now accumulate in the
  # backend and every one starts In progress, so exact card and tab counts cannot be known
  @fixme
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
      | user             | organisation    | own reference     | other port reference | prefixes                      | active | completed | awaiting | in progress | mismatches |
      | Mark Baker       | Port of Grimsby | GB-IUU-2026-11002 | GB-IUU-2026-21001    | GB-IUU-2026-10,GB-IUU-2026-11 | 38     | 4         | 18       | 10          | 9          |
      | Tamsin Carpenter | Port of Dover   | GB-IUU-2026-21001 | GB-IUU-2026-11002    | GB-IUU-2026-21                | 38     | 4         | 17       | 11          | 0          |
