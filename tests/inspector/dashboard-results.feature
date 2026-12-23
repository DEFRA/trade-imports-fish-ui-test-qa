@inspector
Feature: Inspector dashboard notification results

  # The dashboard lists submitted notifications from the backend, which accumulate from every test run.
  # The scenarios use {grimsby} and {grimsbyMulti}, notifications submitted through the importer service
  # for this run (see utils/submitted-notifications.js), and check order without relying on a fixed list.
  # Scenarios tagged @fixme need data the backend does not provide yet. Playwright skips them; remove the
  # tag once the backend provides it.

  Background:
    Given the consignments "{grimsby}, {grimsbyMulti}" have been submitted
    And I am signed in to the inspector service as "Mark Baker"

  Scenario: Active results are grouped by estimated arrival date in ascending order by default
    Given I am on the inspector dashboard
    Then the "Active" results are grouped by arrival date in "Ascending" order

  Scenario: Changing the sort field and direction orders results
    Given I am on the inspector dashboard
    And I monitor the Active results before Apply
    When I select "Consignment Reference" in "Descending" order in the "Active" tab without applying it
    Then the Active results stay unchanged for 1 second before Apply
    When I apply the filters
    Then the "Active" sort is reference descending
    And notification references are in descending order in the "Active" results
    And the "Active" results have no group headings

  Scenario Outline: Search, filters and sort apply together <browser mode>
    Given I am on the inspector dashboard
    And I monitor the Active results before Apply
    When I enter "{grimsbyMulti}" in the "Active" search box without applying it
    And I filter by exporting country "Spain"
    And I select "Consignment Reference" in "Ascending" order in the "Active" tab without applying it
    Then the Active results stay unchanged for 1 second before Apply
    When I apply the filters
    Then the active filters show exporting country "Spain"
    And the "Active" result status shows "Showing 1 result"
    And the "Active" references in order are:
      | reference      |
      | {grimsbyMulti} |
    And the "Active" results have no group headings

    Examples:
      | browser mode    |
      | with JavaScript |

    @no-js
    Examples:
      | browser mode       |
      | without JavaScript |

  Scenario: Changing arrival sort direction reverses the arrival date groups
    Given I am on the inspector dashboard
    When I sort the "Active" tab by "Estimated Arrival" in "Descending" order
    Then the "Active" results are grouped by arrival date in "Descending" order

  Scenario: A result summary shows its reference and consignment details
    Given I am on the inspector dashboard
    When I search the "Active" tab for "{grimsby}"
    Then notification "{grimsby}" shows these summary details:
      | field             | value           |
      | Importer          | Alder Foods Ltd |
      | Exporting country | France          |
    And notification "{grimsby}" shows an arrival date and the time "9:30 am"

  # The batches were those of the frontend's former seed data. Notifications now accumulate in the backend
  @fixme
  Scenario: Loading more Active results appends each exact batch through the final page
    Given I am on the inspector dashboard
    When I sort the "Active" tab by "Consignment Reference" in "Descending" order
    Then the "Active" results appear in these batches by reference suffix:
      | reference suffixes                                          |
      | 11042 11041 11040 11039 11038 11037 11036 11034 11033 11032     |
      | 11031 11030 11029 11028 11026 11025 11024 11023 11022 11021     |
      | 11020 11019 11018 11017 11016 11015 11013 11011 11010 11009     |
      | 11008 11007 11005 11004 11003 11002 11001 10482                 |

  Scenario: Selecting a notification reference opens that notification
    Given I am on the inspector dashboard
    When I search the "Active" tab for "{grimsby}"
    And I open notification "{grimsby}" from the "Active" results
    Then notification "{grimsby}" is open

  Scenario: A multi-commodity summary shows its totals and all lines when expanded
    Given I am on the inspector dashboard
    When I search the "Active" tab for "{grimsbyMulti}"
    Then notification "{grimsbyMulti}" shows these goods summary values:
      | value                  |
      | 2 commodity codes      |
      | 3 species              |
      | Total weight: 2,150 kg |
    And notification "{grimsbyMulti}" shows these default goods lines:
      | code     | species                                  | weight |
      | 03019985 | Rock cook (Centrolabrus exoletus)        | 400 kg |
      |          | Goldsinny-wrasse (Ctenolabrus rupestris) | 250 kg |
    When I expand the goods lines for notification "{grimsbyMulti}"
    Then the goods lines for notification "{grimsbyMulti}" are:
      | code     | species                                  | weight   |
      | 03019985 | Rock cook (Centrolabrus exoletus)        | 400 kg   |
      |          | Goldsinny-wrasse (Ctenolabrus rupestris) | 250 kg   |
      | 03021400 | Atlantic salmon (Salmo salar)            | 1,500 kg |
    And the goods lines for notification "{grimsbyMulti}" can be collapsed

  # The importer service only uploads catch certificates, so the other document types are not counted
  Scenario: Documents provided are listed with their counts
    Given I am on the inspector dashboard
    When I search the "Active" tab for "{grimsbyMulti}"
    Then notification "{grimsbyMulti}" lists these document counts:
      | document count         |
      | Catch certificates (3) |

  # The backend returns no risk flags yet
  @fixme
  Scenario: Applicable review tags are shown with their notification
    Given I am on the inspector dashboard
    When I search the "Active" tab for "GB-IUU-2026-11002"
    Then notification "GB-IUU-2026-11002" has these review tags:
      | tag                            |
      | Weight Mismatch                |
      | Missing Evidence               |
      | Importer Declaration Missing   |

  Scenario Outline: Arrival timing agrees with the displayed arrival date on an Active notification
    Given I am on the inspector dashboard
    When I search for "<reference>" and record the dashboard response date
    Then notification "<reference>" arrives on "<arrival>" and its timing counts the days to it from the response date

    Examples:
      | reference      | arrival                     |
      | {grimsby}      | {grimsby:arrival date}      |
      | {grimsbyMulti} | {grimsbyMulti:arrival date} |

  # The importer service only accepts arrivals in the future, so an overdue notification cannot be submitted
  @fixme
  Scenario: Arrival timing agrees with the displayed arrival date on an overdue Active notification
    Given I am on the inspector dashboard
    When I search for "GB-IUU-2026-11002" and record the dashboard response date
    Then notification "GB-IUU-2026-11002" arrives -1 days from the response date and shows "Overdue by 1 day"
