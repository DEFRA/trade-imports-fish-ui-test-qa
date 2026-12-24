@inspector
Feature: Inspector dashboard search, filter and sort

  # The dashboard lists submitted notifications from the backend, which accumulate from every test run.
  # The scenarios use {grimsby} (France) and {grimsbyMulti} (Spain), notifications submitted through the
  # importer service for this run (see utils/submitted-notifications.js), and check what is shown
  # without relying on a fixed list.
  # Every submitted notification starts In progress and the backend returns no risk flags, so scenarios
  # that need other statuses, completed notifications or risk indicators are tagged @fixme. Playwright
  # skips them; remove the tag once the backend provides that data.

  Background:
    Given the consignments "{grimsby}, {grimsbyMulti}" have been submitted
    And I am signed in to the inspector service as "Mark Baker"

  @fixme
  Scenario: Awaiting inspection card shows only notifications requiring a document check
    Given I am on the inspector dashboard
    And I record the "Awaiting inspection" summary card count
    When I apply the "Awaiting inspection" summary card
    Then the "Awaiting inspection" summary card is applied
    And the result count matches the recorded summary card count
    And all matching notifications have the "Requires document check" status tag

  @fixme
  Scenario: Completed tab count matches notifications with the Completed tag
    Given I am on the inspector dashboard
    When I select the "Completed" tab
    Then the Completed tab count matches all notifications with the "Completed" status tag

  Scenario: Status and exporting country filters only change results after Apply
    Given I am on the inspector dashboard
    And I monitor the Active results before Apply
    When I filter by status "In progress"
    And I filter by exporting country "France"
    Then the Active results stay unchanged for 1 second before Apply
    When I apply the filters
    Then the active filters show status "In progress"
    And the active filters show exporting country "France"
    And results are displayed
    And every displayed notification has the status tag "In progress"
    And every displayed notification has exporting country "France"

  @fixme
  Scenario: Risk and arrival filters combine with status and exporting country after Apply
    Given I am on the inspector dashboard
    When I filter by status "Requires document check"
    And I filter by exporting country "Iceland"
    And I apply the filters
    Then the "Active" tab shows only these notifications:
      | GB-IUU-2026-11021 |
      | GB-IUU-2026-11022 |
      | GB-IUU-2026-11042 |
    Given I monitor the Active results before Apply
    When I filter by risk indicator "Missing Evidence"
    Then the Active results stay unchanged for 1 second before Apply
    When I apply the filters
    Then the "Active" tab shows only these notifications:
      | GB-IUU-2026-11022 |
      | GB-IUU-2026-11042 |
    Given I monitor the Active results before Apply
    When I restrict the "Active" arrival range to the date of "GB-IUU-2026-11042"
    Then the Active results stay unchanged for 1 second before Apply
    When I apply the filters
    Then the "Active" tab shows only notification "GB-IUU-2026-11042"

  @fixme
  Scenario: An arrival range includes both endpoints and excludes the adjacent dates
    Given I am on the inspector dashboard
    When I load the next batch in the "Active" tab
    Then these "Active" notifications arrive on these days relative to "GB-IUU-2026-11026":
      | reference         | days |
      | GB-IUU-2026-11004 | -1   |
      | GB-IUU-2026-11026 | 0    |
      | GB-IUU-2026-11007 | 3    |
      | GB-IUU-2026-11029 | 4    |
    When I set the "Active" arrival range from notification "GB-IUU-2026-11026" to notification "GB-IUU-2026-11007"
    And I apply the filters
    Then the "Active" tab shows only these notifications:
      | GB-IUU-2026-11005 |
      | GB-IUU-2026-11007 |
      | GB-IUU-2026-11026 |
      | GB-IUU-2026-11028 |

  @fixme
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

  Scenario: Removing the status filter keeps the exporting country applied
    Given I am on the inspector dashboard
    And I filter by exporting country "France"
    And I apply the filters
    And the active filters show exporting country "France"
    And I record the Active result message and visible notification references
    When I filter by status "Requires document check"
    And I apply the filters
    Then the active filters show status "Requires document check"
    And the "Active" tab shows no matching notifications
    When I remove the active status filter "Requires document check"
    Then the status filter "Requires document check" is no longer active
    And the Active status control is reset
    And the active filters show exporting country "France"
    And the Active result message and visible notification references are unchanged

  Scenario: Suggestions come from the filtered listing and fill the search box
    Given I am on the inspector dashboard
    When I enter "{grimsby}" in the "Active" search box without applying it
    Then the "Active" search suggests "{grimsby}"
    When I enter "" in the "Active" search box without applying it
    And I filter by exporting country "Spain"
    And I apply the filters
    Then the active filters show exporting country "Spain"
    When I enter "{grimsbyMulti}" in the "Active" search box without applying it
    Then the "Active" search suggests only these references:
      | {grimsbyMulti} |
    When I enter "{grimsby}" in the "Active" search box without applying it
    Then the "Active" search suggests nothing
    When I enter "{grimsbyMulti}" in the "Active" search box without applying it
    And I choose the "Active" search suggestion "{grimsbyMulti}"
    Then the "Active" search box contains "{grimsbyMulti}"

  Scenario Outline: A <match> notification reference search excludes non-matching notifications
    Given I am on the inspector dashboard
    When I submit "Active" search for "<query>"
    Then the "Active" tab shows only notification "{grimsby}"

    Examples:
      | match   | query            |
      | full    | {grimsby}        |
      | partial | {grimsby:suffix} |

  # The notifications are submitted by Oliver Cooper's organisation, Alder Foods Ltd. Other runs submit
  # more, so the check is that every result shown is that importer's
  Scenario Outline: A <match> importer name search excludes non-matching notifications
    Given I am on the inspector dashboard
    When I submit "Active" search for "<query>"
    Then results are displayed
    And every displayed notification has importer "Alder Foods Ltd"

    Examples:
      | match   | query           |
      | full    | Alder Foods Ltd |
      | partial | Alder Foods     |

  Scenario: Importer search ignores letter case and surrounding spaces
    Given I am on the inspector dashboard
    When I submit "Active" search for "  alder foods  "
    Then results are displayed
    And every displayed notification has importer "Alder Foods Ltd"

  Scenario: The dashboard rejects an impossible date submitted past the native input and focuses the summary
    Given I am on the inspector dashboard
    When I submit the raw "Active" arrival date from as "2026-02-30"
    Then the error summary says "Arrival date from must be a real date"
    And the error summary receives focus

  # FIXME: fails on CDP (no "Arrival from" criterion is applied, so 0 removable criteria are shown)
  # but passes locally. Typing into the native date field may behave differently in the CDP Linux
  # container. Check the CDP report's error-context.md or screenshot, fix the step, then remove the tag
  @fixme
  Scenario: The native arrival date field does not submit the impossible date typed on the keyboard
    Given I am on the inspector dashboard
    When I type "02302026" into the native "Active" arrival date from field
    And I apply the filters
    Then "Active" filters and sorting shows exactly these removable criteria:
      | Arrival from: 02/03/2026 |
    And no dashboard error summary is shown

  Scenario: A reversed arrival range is rejected without changing the results
    Given I am on the inspector dashboard
    And I record the Active result message and visible notification references
    When I set the "Active" arrival date range from "2026-10-31" to "2026-10-28"
    And I apply the filters
    Then the error summary says "Arrival date to must be the same as or after arrival date from"
    And the Active result message and visible notification references are unchanged

  Scenario: An unmatched search updates the live result count and clearing it restores the results
    Given I am on the inspector dashboard
    And I record the Active result message and visible notification references
    When I search the "Active" tab for "NO-MATCH-INSPECTOR-000000"
    Then the "Active" tab shows no matching notifications
    And the "Active" result status shows "Showing 0 results"
    When I click Clear all on the dashboard
    Then the original Active result message and notification references return

  @fixme
  Scenario: Exporting country updates the result count while keeping the workload card and search applied
    Given I am on the inspector dashboard
    When I apply the "Awaiting inspection" summary card
    And I submit "Active" search for "New England"
    And I filter by exporting country "France"
    And I apply the filters
    Then "Active" filters and sorting shows exactly these removable criteria:
      | View: Awaiting inspection |
      | Search: New England       |
      | Exporting country: France |
    And the "Active" tab shows only these notifications:
      | GB-IUU-2026-11001 |
      | GB-IUU-2026-11002 |
    And the "Active" result status shows "Showing 2 results"
    When I filter by exporting country "India"
    And I apply the filters
    Then "Active" filters and sorting shows exactly these removable criteria:
      | View: Awaiting inspection |
      | Search: New England       |
      | Exporting country: India  |
    And the "Active" tab shows no matching notifications
    And the "Active" result status shows "Showing 0 results"
    When I remove the "Exporting country: India" criterion in the "Active" tab
    Then "Active" filters and sorting shows exactly these removable criteria:
      | View: Awaiting inspection |
      | Search: New England       |
    And the "Active" exporting country control shows "All origins"
    And the "Awaiting inspection" summary card is applied
    And the "Active" search box contains "New England"
    And the "Active" tab shows only these notifications:
      | GB-IUU-2026-11001 |
      | GB-IUU-2026-11002 |
      | GB-IUU-2026-11003 |
      | GB-IUU-2026-11013 |
      | GB-IUU-2026-11021 |
      | GB-IUU-2026-11034 |
      | GB-IUU-2026-11041 |
    And the "Active" result status shows "Showing 7 results"

  @fixme
  Scenario: Removing the search keeps the workload card and exporting country applied
    Given I am on the inspector dashboard
    When I apply the "Awaiting inspection" summary card
    And I submit "Active" search for "New England"
    And I filter by exporting country "Iceland"
    And I apply the filters
    Then the "Active" tab shows only notification "GB-IUU-2026-11021"
    When I remove the "Search: New England" criterion in the "Active" tab
    Then "Active" filters and sorting shows exactly these removable criteria:
      | View: Awaiting inspection   |
      | Exporting country: Iceland |
    And the "Active" search box contains ""
    And the "Awaiting inspection" summary card is applied
    And the "Active" exporting country control shows "Iceland"
    And the "Active" tab shows only these notifications:
      | GB-IUU-2026-11021 |
      | GB-IUU-2026-11022 |
      | GB-IUU-2026-11042 |

  @fixme
  Scenario: Removing the workload card keeps the search and exporting country applied
    Given I am on the inspector dashboard
    When I apply the "Awaiting inspection" summary card
    And I submit "Active" search for "GB-IUU-2026-110"
    And I filter by exporting country "Canada"
    And I apply the filters
    Then the "Active" tab shows only these notifications:
      | GB-IUU-2026-11028 |
      | GB-IUU-2026-11038 |
    When I remove the "View: Awaiting inspection" criterion in the "Active" tab
    Then "Active" filters and sorting shows exactly these removable criteria:
      | Search: GB-IUU-2026-110    |
      | Exporting country: Canada |
    And the "Awaiting inspection" summary card is no longer applied
    And the "Active" search box contains "GB-IUU-2026-110"
    And the "Active" exporting country control shows "Canada"
    And the "Active" tab shows only these notifications:
      | GB-IUU-2026-11018 |
      | GB-IUU-2026-11028 |
      | GB-IUU-2026-11038 |

  @fixme
  Scenario: Removing the risk indicator keeps status and exporting country applied
    Given I am on the inspector dashboard
    When I filter by status "Requires document check"
    And I filter by exporting country "Iceland"
    And I filter by risk indicator "Missing Evidence"
    And I apply the filters
    Then "Active" filters and sorting shows exactly these removable criteria:
      | Status: Requires document check  |
      | Exporting country: Iceland       |
      | Risk indicator: Missing Evidence |
    And the "Active" tab shows only these notifications:
      | GB-IUU-2026-11022 |
      | GB-IUU-2026-11042 |
    When I remove the "Risk indicator: Missing Evidence" criterion in the "Active" tab
    Then "Active" filters and sorting shows exactly these removable criteria:
      | Status: Requires document check |
      | Exporting country: Iceland      |
    And the "Active" risk indicator control shows "All risk indicators"
    And the "Active" tab shows only these notifications:
      | GB-IUU-2026-11021 |
      | GB-IUU-2026-11022 |
      | GB-IUU-2026-11042 |

  @fixme
  Scenario Outline: Removing arrival <cleared> keeps arrival <retained> and exporting country applied
    Given I am on the inspector dashboard
    When I filter by exporting country "Canada"
    And I apply the filters
    And I restrict the "Active" arrival range to the date of "GB-IUU-2026-11038"
    And I apply the filters
    Then "Active" filters and sorting shows exactly these removable criteria:
      | Exporting country: Canada |
      | Arrival from              |
      | Arrival to                |
    And the "Active" tab shows only notification "GB-IUU-2026-11038"
    When I remove the "Arrival <cleared>" criterion in the "Active" tab
    Then "Active" filters and sorting shows exactly these removable criteria:
      | Exporting country: Canada |
      | Arrival <retained>        |
    And the "Active" arrival date "<cleared>" control is cleared and "<retained>" keeps the selected date
    And the "Active" tab shows only these notifications:
      | GB-IUU-2026-11038 |
      | <added>          |

    Examples:
      | cleared | retained | added            |
      | from    | to       | GB-IUU-2026-11028 |
      | to      | from     | GB-IUU-2026-11018 |

  @fixme
  Scenario: Clear all clears the search, workload card and form filters
    Given I am on the inspector dashboard
    And I record the Active result message and visible notification references
    When I apply the "Awaiting inspection" summary card
    And I submit "Active" search for "New England"
    And I filter by status "Requires document check"
    And I filter by exporting country "France"
    And I filter by risk indicator "Weight Mismatch"
    And I restrict the "Active" arrival range to the date of "GB-IUU-2026-11002"
    And I apply the filters
    Then "Active" filters and sorting shows exactly these removable criteria:
      | View: Awaiting inspection       |
      | Search: New England             |
      | Status: Requires document check |
      | Exporting country: France       |
      | Risk indicator: Weight Mismatch |
      | Arrival from                    |
      | Arrival to                      |
    And the "Active" tab shows only notification "GB-IUU-2026-11002"
    And the "Awaiting inspection" summary card is applied
    And the "Active" search box contains "New England"
    When I click Clear all on the dashboard
    Then the "Active" form filters are reset
    And the "Awaiting inspection" summary card is no longer applied
    And "Active" filters and sorting has no removable criteria
    And the original Active result message and notification references return

  # No notification awaits inspection, so the workload card is left out until the backend provides one
  Scenario: Returning from a notification restores the dashboard selections and result order
    Given I am on the inspector dashboard
    When I sort the "Active" tab by "Consignment Reference" in "Descending" order
    And I search the "Active" tab using a partial reference shared by two results
    And I open the first of at least two "Active" results
    And I return to the dashboard using the notification back link
    Then the "Active" tab is selected
    And the "Active" search term is restored
    And the "Active" sort is reference descending
    And the "Active" notification references return in the same order

  @fixme
  Scenario: Returning from a completed notification keeps the Completed tab selected
    Given I am on the inspector dashboard
    When I select the "Completed" tab
    Then the "Completed" tab is selected
    When I open the first of at least two "Completed" results
    And I return to the dashboard using the notification back link
    Then the "Completed" tab is selected
    And the "Completed" notification references return in the same order
