@inspector
Feature: Inspector dashboard search, filter and sort

  Background:
    Given I am signed in to the inspector service as "Aren Valtoris-Okafor"

  Scenario: Awaiting inspection card shows only notifications requiring a document check
    Given I am on the inspector dashboard
    And I record the "Awaiting inspection" summary card count
    When I apply the "Awaiting inspection" summary card
    Then the "Awaiting inspection" summary card is applied
    And the result count matches the recorded summary card count
    And all matching notifications have the "Requires document check" status tag

  Scenario: Completed tab count matches notifications with the Completed tag
    Given I am on the inspector dashboard
    When I select the "Completed" tab
    Then the Completed tab count matches all notifications with the "Completed" status tag

  Scenario: Can filter by status and exporting country
    Given I am on the inspector dashboard
    When I filter by status "In progress"
    And I filter by exporting country "India"
    And I apply the filters
    Then the active filters show status "In progress"
    And the active filters show exporting country "India"
    And results are displayed
    And every displayed notification has the status tag "In progress"
    And every displayed notification has exporting country "India"

  Scenario: Can clear the status filter with Clear all
    Given I record the dashboard notification count
    When I filter by status "In progress"
    And I apply the filters
    Then the active filters show status "In progress"
    And the dashboard shows fewer notifications than before filtering
    And every displayed notification has the status tag "In progress"
    When I click Clear all on the dashboard
    Then the status filter "In progress" is no longer active
    And the dashboard notification count returns to its original value

  Scenario: Can clear the status filter with its active filter chip
    Given I record the dashboard notification count
    When I filter by status "In progress"
    And I apply the filters
    Then the active filters show status "In progress"
    And the dashboard shows fewer notifications than before filtering
    And every displayed notification has the status tag "In progress"
    When I remove the active status filter "In progress"
    Then the status filter "In progress" is no longer active
    And the dashboard notification count returns to its original value

  Scenario: An unmatched search updates the live result count and clearing it restores the results
    Given I am on the inspector dashboard
    And I record the Active result message and visible notification references
    When I search the "Active" tab for "NO-MATCH-INSPECTOR-000000"
    Then the "Active" tab shows no matching notifications
    And the "Active" result status shows "Showing 0 results"
    When I click Clear all on the dashboard
    Then the original Active result message and notification references return

  Scenario: Returning from a notification restores the dashboard selections and result order
    Given I am on the inspector dashboard
    When I apply the "Awaiting inspection" summary card
    And I filter by exporting country "Iceland"
    And I sort the "Active" tab by "Consignment Reference" in "Descending" order
    And I search the "Active" tab using a partial reference shared by two results
    And I open the first of at least two "Active" results
    And I return to the dashboard using the notification back link
    Then the "Active" tab is selected
    And the "Active" search term is restored
    And the "Awaiting inspection" summary card is applied
    And the active filters show exporting country "Iceland"
    And the "Active" sort is reference descending
    And the "Active" notification references return in the same order

  Scenario: Returning from a completed notification keeps the Completed tab selected
    Given I am on the inspector dashboard
    When I select the "Completed" tab
    Then the "Completed" tab is selected
    When I open the first of at least two "Completed" results
    And I return to the dashboard using the notification back link
    Then the "Completed" tab is selected
    And the "Completed" notification references return in the same order
