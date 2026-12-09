@importer
Feature: Commodity details

  Background:
    Given I am signed in as "North Quay Importer"
    And I start a new import
    And I select the transport method "Ship or vessel" and save and continue
    And I have entered valid arrival details
    And I select "France" as the country of export
    And I save and continue
    And I am redirected to commodity details

  # V1 — FISB-75: required commodity details
  Scenario Outline: An entry with <details> cannot be added
    When I enter commodity code "<code>", species "<species>" and weight "<weight>"
    And I click Add commodity
    Then the commodity error summary contains only "<errors>"
    And the commodity row count is 0

    Examples:
      | details          | code     | species   | weight | errors                                                                               |
      | no details       |          |           |        | Select a commodity code \| Select a species \| Enter a valid weight in kilograms      |
      | weight only      |          |           | 1      | Select a commodity code \| Select a species                                          |
      | code only        | 03019985 |           |        | Select a species \| Enter a valid weight in kilograms                                 |
      | code and weight  | 03019985 |           | 1      | Select a species                                                                     |
      | code and species | 03019985 | Rock cook |        | Enter a valid weight in kilograms                                                    |

  # V2 — FISB-75: invalid weights
  Scenario Outline: A weight of <weight> kg cannot be added
    When I add commodity code "03019985", species "Rock cook" and weight "<weight>"
    Then the commodity error summary contains only "Enter a valid weight in kilograms"
    And the commodity row count is 0

    Examples:
      | weight |
      | 0      |
      | -2     |

  # V3 — FISB-75: accepted decimal weights
  Scenario Outline: A weight of <weight> kg can be added
    When I add commodity code "03019985", species "Rock cook" and weight "<weight>"
    Then the commodity table shows:
      | code     | species   | weight   |
      | 03019985 | Rock cook | <weight> |
    And the commodity entry fields are cleared

    Examples:
      | weight  |
      | 2.123   |
      | 1.23456 |

  # V4 — FISB-75: continue without an added commodity
  Scenario Outline: Continuing with an empty table and <details> is blocked
    When I enter commodity code "<code>", species "<species>" and weight "<weight>"
    And I save and continue
    Then I remain on Commodity details
    And the commodity error summary contains only "<error>"
    And the commodity row count is 0

    Examples:
      | details           | code     | species   | weight | error                                                       |
      | a blank form      |          |           |        | Add at least one commodity before continuing.               |
      | a partial entry   | 03019985 |           |        | Add or clear selected commodity details before continuing   |
      | an unadded entry  | 03019985 | Rock cook | 1      | Add or clear selected commodity details before continuing   |

  # V5 — FISB-75: continue with an unadded entry
  Scenario Outline: Continuing with an added row and an unadded entry containing <details> is blocked
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    When I enter commodity code "<code>", species "<species>" and weight "<weight>"
    And I save and continue
    Then I remain on Commodity details
    And the commodity error summary contains only "Add or clear selected commodity details before continuing"
    And the commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |

    Examples:
      | details          | code     | species           | weight |
      | code only        | 03019985 |                   |        |
      | weight only      |          |                   | 2      |
      | code and species | 03019985 | Goldsinny-wrasse  |        |
      | code and weight  | 03019985 |                   | 2      |
      | all fields       | 03019985 | Goldsinny-wrasse  | 2      |

  # V6 — FISB-75: species are limited by the full commodity code
  Scenario: Only species for the selected commodity code can be added
    When I select commodity code "03019985"
    Then the species options are "Corkwing wrasse | Goldsinny-wrasse | Rock cook"
    When I select commodity species "Rock cook"
    And I select commodity code "03021400"
    Then the species options are "Atlantic salmon"
    When I enter commodity weight "1"
    And I click Add commodity
    Then commodity code "03021400" with species "Rock cook" is not in the table

  # A1 — FISB-75: add a commodity
  Scenario: Adding a commodity shows its details and clears the entry fields
    When I add commodity code "03019985", species "Rock cook" and weight "1"
    Then the commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |
    And the commodity entry fields are cleared

  # A2 — FISB-75: continue with an added commodity
  Scenario: Saving one commodity opens review and the saved row is displayed on return
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    When I save and continue
    Then I am taken to review extracted information
    When I reopen Commodity details by URL
    Then the commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |

  # A3 — FISB-76: retain distinct species for the same code
  Scenario: Adding two species for the same commodity code keeps separate rows
    When I add commodity code "03019985", species "Rock cook" and weight "1"
    And I add commodity code "03019985", species "Goldsinny-wrasse" and weight "2"
    Then the commodity table shows:
      | code     | species          | weight |
      | 03019985 | Rock cook        | 1      |
      | 03019985 | Goldsinny-wrasse | 2      |

  # A4 — FISB-76: retain and display multiple saved commodities
  Scenario: Multiple commodity codes are displayed after saving and returning from review
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    And I add commodity code "03021400", species "Atlantic salmon" and weight "2"
    Then the commodity table shows:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |
    When I save and continue
    Then I am taken to review extracted information
    When I reopen Commodity details by URL
    Then the commodity table shows:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |

  # FISB-76: add another commodity to a notification with a saved commodity
  Scenario: Adding another commodity after saving retains both rows
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    When I save and continue
    Then I am taken to review extracted information
    When I follow the Back link from review to Commodity details
    Then the commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |
    When I add commodity code "03021400", species "Atlantic salmon" and weight "2"
    And I save and continue
    Then I am taken to review extracted information
    When I follow the Back link from review to Commodity details
    Then the commodity table shows:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |

  # A5 — FISB-76: remove just the selected commodity
  Scenario: Removing a selected row leaves only the other row after saving
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    And I add commodity code "03019985", species "Goldsinny-wrasse" and weight "2"
    When I remove commodity code "03019985" with species "Rock cook"
    Then the commodity table shows:
      | code     | species          | weight |
      | 03019985 | Goldsinny-wrasse | 2      |
    When I save and continue
    Then I am taken to review extracted information
    When I reopen Commodity details by URL
    Then the commodity table shows:
      | code     | species          | weight |
      | 03019985 | Goldsinny-wrasse | 2      |

  # A6 — FISB-75/FISB-76: removing the only row restores the minimum-one rule
  Scenario: Removing the only row blocks continuing to review
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    When I remove commodity code "03019985" with species "Rock cook"
    Then the commodity row count is 0
    When I dismiss the commodity code options
    And I save and continue
    Then I remain on Commodity details
    And the commodity error summary contains only "Add at least one commodity before continuing."

  # FISB-76: display multiple commodities on one page
  Scenario: Fifteen different commodities are displayed in one table
    When I add these commodities:
      | code     | species               | weight |
      | 03019985 | Rock cook             | 1      |
      | 03021180 | Sea trout             | 2      |
      | 03021400 | Atlantic salmon       | 3      |
      | 03022110 | Greenland halibut     | 4      |
      | 03022130 | Atlantic halibut      | 5      |
      | 03022200 | European plaice       | 6      |
      | 03022300 | Common sole           | 7      |
      | 03022400 | Turbot                | 8      |
      | 03022910 | Four-spot megrim      | 9      |
      | 03022980 | Brill                 | 10     |
      | 03023190 | Albacore              | 11     |
      | 03023410 | Bigeye tuna           | 12     |
      | 03023519 | Atlantic bluefin tuna | 13     |
      | 03024100 | Atlantic herring      | 14     |
      | 03024200 | European anchovy      | 15     |
    Then the commodity table shows:
      | code     | species               | weight |
      | 03019985 | Rock cook             | 1      |
      | 03021180 | Sea trout             | 2      |
      | 03021400 | Atlantic salmon       | 3      |
      | 03022110 | Greenland halibut     | 4      |
      | 03022130 | Atlantic halibut      | 5      |
      | 03022200 | European plaice       | 6      |
      | 03022300 | Common sole           | 7      |
      | 03022400 | Turbot                | 8      |
      | 03022910 | Four-spot megrim      | 9      |
      | 03022980 | Brill                 | 10     |
      | 03023190 | Albacore              | 11     |
      | 03023410 | Bigeye tuna           | 12     |
      | 03023519 | Atlantic bluefin tuna | 13     |
      | 03024100 | Atlantic herring      | 14     |
      | 03024200 | European anchovy      | 15     |

  # FISB-76: removing a saved commodity only takes effect when saved
  Scenario: A removed commodity reappears after going back without saving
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

  # FISB-76: the same code and species cannot be added twice
  Scenario: Adding the same commodity code and species again leaves the original row unchanged
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    When I add commodity code "03019985", species "Rock cook" and weight "9"
    Then the commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |
