@importer
Feature: Commodity details

  Background:
    Given I am signed in as "North Quay Importer"
    And I start a new import
    And I select the transport method "Ship or vessel" and save and continue
    And I have entered valid arrival details
    And I select a random non-EU country as the country of export
    And I enter the CHED reference "CHEDP.GB.2026.1234567"
    And I save and continue
    And I am redirected to commodity details

  # Commodities are only saved by Save and continue, so adding or a blocked save stores none
  @db
  Scenario Outline: Commodity Details-01: An entry with <details> cannot be added
    When I enter commodity code "<code>", species "<species>" and weight "<weight>"
    And I click Add commodity
    Then the commodity error summary contains only "<errors>"
    And the commodity row count is 0
    And the draft in the database has no commodities

    Examples:
      | details          | code     | species   | weight | errors                                                                               |
      | no details       |          |           |        | Select a commodity code \| Select a species \| Enter a valid weight in kilograms      |
      | weight only      |          |           | 1      | Select a commodity code \| Select a species                                          |
      | code only        | 03019985 |           |        | Select a species \| Enter a valid weight in kilograms                                 |
      | code and weight  | 03019985 |           | 1      | Select a species                                                                     |
      | code and species | 03019985 | Rock cook |        | Enter a valid weight in kilograms                                                    |


  @db
  Scenario Outline: Commodity Details-02: A weight of <weight> kg cannot be added
    When I add commodity code "03019985", species "Rock cook" and weight "<weight>"
    Then the commodity error summary contains only "<error>"
    And the commodity row count is 0
    And the draft in the database has no commodities

    Examples:
      | weight | error                                             |
      | 0      | Enter a valid weight in kilograms                 |
      | -2     | Enter a valid weight in kilograms                 |
      | 1.1234 | Enter a weight with no more than 3 decimal places |


  # Trailing zeros are dropped when the weight is saved, so 1.100 is shown as 1.1
  @db
  Scenario Outline: Commodity Details-03: A weight of <weight> kg can be added
    When I add commodity code "03019985", species "Rock cook" and weight "<weight>"
    Then the commodity table shows:
      | code     | species   | weight  |
      | 03019985 | Rock cook | <shown> |
    And the commodity entry fields are cleared
    When I save and continue
    Then I am taken to review extracted information
    And the saved notification in the database holds the commodities:
      | code     | species   | weight  |
      | 03019985 | Rock cook | <shown> |

    Examples:
      | weight | shown |
      | 2.123  | 2.123 |
      | 1.123  | 1.123 |
      | 1.100  | 1.1   |


  @db
  Scenario Outline: Commodity Details-04: Continuing with an empty table and <details> is blocked
    When I enter commodity code "<code>", species "<species>" and weight "<weight>"
    And I save and continue
    Then I remain on Commodity details
    And the commodity error summary contains only "<error>"
    And the commodity row count is 0
    And the draft in the database has no commodities

    Examples:
      | details           | code     | species   | weight | error                                                       |
      | a blank form      |          |           |        | Add at least one commodity before continuing.               |
      | a partial entry   | 03019985 |           |        | Add or clear selected commodity details before continuing   |
      | an unadded entry  | 03019985 | Rock cook | 1      | Add or clear selected commodity details before continuing   |


  @db
  Scenario Outline: Commodity Details-05: Continuing with an added row and an unadded entry containing <details> is blocked
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    When I enter commodity code "<code>", species "<species>" and weight "<weight>"
    And I save and continue
    Then I remain on Commodity details
    And the commodity error summary contains only "Add or clear selected commodity details before continuing"
    And the commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |
    And the draft in the database has no commodities

    Examples:
      | details          | code     | species           | weight |
      | code only        | 03019985 |                   |        |
      | weight only      |          |                   | 2      |
      | code and species | 03019985 | Goldsinny-wrasse  |        |
      | code and weight  | 03019985 |                   | 2      |
      | all fields       | 03019985 | Goldsinny-wrasse  | 2      |


  @db
  Scenario: Commodity Details-06: Only species for the selected commodity code can be added
    When I select commodity code "03019985"
    Then the species options are "Corkwing wrasse | Goldsinny-wrasse | Rock cook"
    When I select commodity species "Rock cook"
    And I select commodity code "03021400"
    Then the species options are "Atlantic salmon"
    When I enter commodity weight "1"
    And I click Add commodity
    Then commodity code "03021400" with species "Rock cook" is not in the table
    And the draft in the database has no commodities


  @db
  Scenario: Commodity Details-07: Adding a commodity shows its details and clears the entry fields
    When I add commodity code "03019985", species "Rock cook" and weight "1"
    Then the commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |
    And the commodity entry fields are cleared
    And the draft in the database has no commodities


  @db
  Scenario: Commodity Details-08: Saving one commodity opens review and the saved row is displayed on return
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    When I save and continue
    Then I am taken to review extracted information
    And the saved notification in the database holds the commodities:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |
    When I reopen Commodity details by URL
    Then the commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |


  @db
  Scenario: Commodity Details-09: Adding two species for the same commodity code keeps separate rows
    When I add commodity code "03019985", species "Rock cook" and weight "1"
    And I add commodity code "03019985", species "Goldsinny-wrasse" and weight "2"
    Then the commodity table shows:
      | code     | species          | weight |
      | 03019985 | Rock cook        | 1      |
      | 03019985 | Goldsinny-wrasse | 2      |
    When I save and continue
    Then I am taken to review extracted information
    And the saved notification in the database holds the commodities:
      | code     | species          | weight |
      | 03019985 | Rock cook        | 1      |
      | 03019985 | Goldsinny-wrasse | 2      |


  @db
  Scenario: Commodity Details-10: Multiple commodity codes are displayed after saving and returning from review
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    And I add commodity code "03021400", species "Atlantic salmon" and weight "2"
    Then the commodity table shows:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |
    When I save and continue
    Then I am taken to review extracted information
    And the saved notification in the database holds the commodities:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |
    When I reopen Commodity details by URL
    Then the commodity table shows:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |


  # Also checks that saving commodities leaves the transport and consignment details unchanged
  @db
  Scenario: Commodity Details-11: Adding another commodity after saving retains both rows
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    When I save and continue
    Then I am taken to review extracted information
    And the saved notification in the database holds the commodities:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |
    When I follow the Back link from review to Commodity details
    Then the commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |
    When I add commodity code "03021400", species "Atlantic salmon" and weight "2"
    And I save and continue
    Then I am taken to review extracted information
    And the saved notification in the database holds the commodities:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |
    And the database holds a draft for "North Quay Importer" with transport method "Ship or vessel"
    And the draft in the database holds the consignment details I entered
    When I follow the Back link from review to Commodity details
    Then the commodity table shows:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |


  @db
  Scenario: Commodity Details-12: Removing a selected row leaves only the other row after saving
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    And I add commodity code "03019985", species "Goldsinny-wrasse" and weight "2"
    When I remove commodity code "03019985" with species "Rock cook"
    Then the commodity table shows:
      | code     | species          | weight |
      | 03019985 | Goldsinny-wrasse | 2      |
    When I save and continue
    Then I am taken to review extracted information
    And the saved notification in the database holds the commodities:
      | code     | species          | weight |
      | 03019985 | Goldsinny-wrasse | 2      |
    When I reopen Commodity details by URL
    Then the commodity table shows:
      | code     | species          | weight |
      | 03019985 | Goldsinny-wrasse | 2      |


  @db
  Scenario: Commodity Details-13: Removing the only row blocks continuing to review
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    When I remove commodity code "03019985" with species "Rock cook"
    Then the commodity row count is 0
    When I dismiss the commodity code options
    And I save and continue
    Then I remain on Commodity details
    And the commodity error summary contains only "Add at least one commodity before continuing."
    And the draft in the database has no commodities


  @db
  Scenario: Commodity Details-14: Fifteen different commodities are displayed in one table
    When I add these commodities:
      | code     | species               | weight   |
      | 03019985 | Rock cook             | 0.5      |
      | 03021180 | Sea trout             | 0.001    |
      | 03021400 | Atlantic salmon       | 0.75     |
      | 03022110 | Greenland halibut     | 1.5      |
      | 03022130 | Atlantic halibut      | 10       |
      | 03022200 | European plaice       | 25       |
      | 03022300 | Common sole           | 100      |
      | 03022400 | Turbot                | 250      |
      | 03022910 | Four-spot megrim      | 1000     |
      | 03022980 | Brill                 | 2500     |
      | 03023190 | Albacore              | 5000     |
      | 03023410 | Bigeye tuna           | 9999.999 |
      | 03023519 | Atlantic bluefin tuna | 10000    |
      | 03024100 | Atlantic herring      | 12.345   |
      | 03024200 | European anchovy      | 0.1      |
    Then the commodity table shows:
      | code     | species               | weight   |
      | 03019985 | Rock cook             | 0.5      |
      | 03021180 | Sea trout             | 0.001    |
      | 03021400 | Atlantic salmon       | 0.75     |
      | 03022110 | Greenland halibut     | 1.5      |
      | 03022130 | Atlantic halibut      | 10       |
      | 03022200 | European plaice       | 25       |
      | 03022300 | Common sole           | 100      |
      | 03022400 | Turbot                | 250      |
      | 03022910 | Four-spot megrim      | 1000     |
      | 03022980 | Brill                 | 2500     |
      | 03023190 | Albacore              | 5000     |
      | 03023410 | Bigeye tuna           | 9999.999 |
      | 03023519 | Atlantic bluefin tuna | 10000    |
      | 03024100 | Atlantic herring      | 12.345   |
      | 03024200 | European anchovy      | 0.1      |
    When I save and continue
    Then I am taken to review extracted information
    And the saved notification in the database holds the commodities:
      | code     | species               | weight   |
      | 03019985 | Rock cook             | 0.5      |
      | 03021180 | Sea trout             | 0.001    |
      | 03021400 | Atlantic salmon       | 0.75     |
      | 03022110 | Greenland halibut     | 1.5      |
      | 03022130 | Atlantic halibut      | 10       |
      | 03022200 | European plaice       | 25       |
      | 03022300 | Common sole           | 100      |
      | 03022400 | Turbot                | 250      |
      | 03022910 | Four-spot megrim      | 1000     |
      | 03022980 | Brill                 | 2500     |
      | 03023190 | Albacore              | 5000     |
      | 03023410 | Bigeye tuna           | 9999.999 |
      | 03023519 | Atlantic bluefin tuna | 10000    |
      | 03024100 | Atlantic herring      | 12.345   |
      | 03024200 | European anchovy      | 0.1      |


  @db
  Scenario: Commodity Details-15: A removed commodity reappears after going back without saving
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    And I add commodity code "03021400", species "Atlantic salmon" and weight "2"
    When I save and continue
    Then I am taken to review extracted information
    When I reopen Commodity details by URL
    Then the commodity table shows:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |
    When I remove commodity code "03019985" with species "Rock cook"
    Then the commodity table shows:
      | code     | species         | weight |
      | 03021400 | Atlantic salmon | 2      |
    When I follow the Back link to Consignment details
    And I save and continue
    Then I am redirected to commodity details
    And the commodity table shows:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |
    And the saved notification in the database holds the commodities:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |


  @db
  Scenario: Commodity Details-16: Adding the same commodity code and species again leaves the original row unchanged
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    When I add commodity code "03019985", species "Rock cook" and weight "9"
    Then the commodity error summary contains only "This commodity and species have already been added"
    And the commodity row count is 1
    And the commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |
    When I clear the commodity entry fields
    Then the commodity entry fields are cleared
    When I save and continue
    Then I am taken to review extracted information
    And the saved notification in the database holds the commodities:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |