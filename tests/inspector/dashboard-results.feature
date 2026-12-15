@inspector
Feature: Inspector dashboard notification results

  Background:
    Given I am signed in to the inspector service as "Aren Valtoris-Okafor"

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
    When I enter "GB-IUU-2026-1102" in the "Active" search box without applying it
    And I filter by exporting country "Iceland"
    And I select "Consignment Reference" in "Ascending" order in the "Active" tab without applying it
    Then the Active results stay unchanged for 1 second before Apply
    When I apply the filters
    Then the active filters show exporting country "Iceland"
    And the "Active" result status shows "Showing 2 results"
    And the "Active" references in order are:
      | reference         |
      | GB-IUU-2026-11021 |
      | GB-IUU-2026-11022 |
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
    When I search the "Active" tab for "GB-IUU-2026-11002"
    Then notification "GB-IUU-2026-11002" shows these summary details:
      | field             | value                                 |
      | Importer          | New England Seafood International Ltd |
      | Exporting country | France                                |
    And notification "GB-IUU-2026-11002" shows an arrival date and the time "9:00am"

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
    When I search the "Active" tab for "GB-IUU-2026-11002"
    And I open notification "GB-IUU-2026-11002" from the "Active" results
    Then notification "GB-IUU-2026-11002" is open

  Scenario: A multi-commodity summary shows its totals and all lines when expanded
    Given I am on the inspector dashboard
    When I search the "Active" tab for "GB-IUU-2026-11021"
    Then notification "GB-IUU-2026-11021" shows these goods summary values:
      | value                |
      | 5 commodity codes    |
      | 12 species           |
      | Total weight: 8,170 kg |
    And notification "GB-IUU-2026-11021" shows these default goods lines:
      | code     | species            | weight   |
      | 03024400 | Atlantic mackerel  | 1,200 kg |
      |          | Pacific chub mackerel | 800 kg   |
    When I expand the goods lines for notification "GB-IUU-2026-11021"
    Then the goods lines for notification "GB-IUU-2026-11021" are:
      | code     | species             | weight   |
      | 03024400 | Atlantic mackerel   | 1,200 kg |
      |          | Pacific chub mackerel | 800 kg   |
      | 03025419 | Argentine hake      | 1,100 kg |
      |          | European hake       | 900 kg   |
      | 03025940 | Blue ling           | 600 kg   |
      |          | Ling                | 450 kg   |
      |          | Spanish ling        | 320 kg   |
      | 03022300 | Common sole         | 1,050 kg |
      |          | Sand sole           | 700 kg   |
      | 03028115 | Catsharks, etc. nei | 500 kg   |
      |          | Iceland catshark    | 300 kg   |
      |          | Mouse catshark      | 250 kg   |
    And the goods lines for notification "GB-IUU-2026-11021" can be collapsed

  Scenario: Documents provided are listed with their counts
    Given I am on the inspector dashboard
    When I search the "Active" tab for "GB-IUU-2026-11021"
    Then notification "GB-IUU-2026-11021" lists these document counts:
      | document count                     |
      | Catch certificates (5)             |
      | Processing statements (3)          |
      | Non-manipulation declarations (2)  |
      | Additional documents (2)           |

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
    Then notification "<reference>" arrives <days> days from the response date and shows "<timing>"

    Examples:
      | reference         | days | timing            |
      | GB-IUU-2026-11021 | 2    | Arrival in 2 days |
      | GB-IUU-2026-11002 | -1   | Overdue by 1 day  |
