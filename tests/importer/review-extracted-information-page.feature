@importer
Feature: Review extracted information

  Background:
    Given I am signed in as "North Quay Importer"
    And I start a new import
    And I select the transport method "Ship or vessel" and save and continue
    And I have entered valid arrival details
    And I select a random non-EU country as the country of export
    And I enter the CHED reference "CHEDP.GB.2026.1234567"
    And I save and continue
    And I am redirected to commodity details

  Scenario: Review Extracted Information-01: The review page shows a saved commodity
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    And I save and continue
    And I am taken to Supporting documents
    And I upload the supporting document "catch-certificate.pdf" and wait for it to be uploaded
    When I save and continue
    Then I am taken to review extracted information
    And the review commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |

  Scenario: Review Extracted Information-02: The review page shows several saved commodities in the order they were added
    Given I add commodity code "03021400", species "Atlantic salmon" and weight "2.123"
    And I add commodity code "03019985", species "Rock cook" and weight "1"
    And I add commodity code "03019985", species "Goldsinny-wrasse" and weight "3"
    And I save and continue
    And I am taken to Supporting documents
    And I upload the supporting document "catch-certificate.pdf" and wait for it to be uploaded
    When I save and continue
    Then I am taken to review extracted information
    And the review commodity table shows:
      | code     | species          | weight |
      | 03021400 | Atlantic salmon  | 2.123  |
      | 03019985 | Rock cook        | 1      |
      | 03019985 | Goldsinny-wrasse | 3      |

  Scenario: Review Extracted Information-03: The review page shows a weight with three decimal places exactly as saved
    Given I add commodity code "03019985", species "Rock cook" and weight "1.123"
    And I save and continue
    And I am taken to Supporting documents
    And I upload the supporting document "catch-certificate.pdf" and wait for it to be uploaded
    When I save and continue
    Then I am taken to review extracted information
    And the review commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1.123  |

  Scenario: Review Extracted Information-04: Selecting Change opens Commodity details
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    And I save and continue
    And I am taken to Supporting documents
    And I upload the supporting document "catch-certificate.pdf" and wait for it to be uploaded
    And I save and continue
    And I am taken to review extracted information
    When I select Change for the commodity details
    Then I am taken to Commodity details from the review page
    And the commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |

  Scenario: Review Extracted Information-05: Changing commodities from the review page updates the review table
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    And I add commodity code "03021400", species "Atlantic salmon" and weight "2"
    And I save and continue
    And I am taken to Supporting documents
    And I upload the supporting document "catch-certificate.pdf" and wait for it to be uploaded
    And I save and continue
    And I am taken to review extracted information
    And the review commodity table shows:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |
    When I select Change for the commodity details
    And I add commodity code "03022400", species "Turbot" and weight "3.5"
    And I remove commodity code "03019985" with species "Rock cook"
    And I add commodity code "03019985", species "Goldsinny-wrasse" and weight "4"
    And I save and continue
    Then I am returned to the review page
    And the review commodity table shows:
      | code     | species          | weight |
      | 03021400 | Atlantic salmon  | 2      |
      | 03022400 | Turbot           | 3.5    |
      | 03019985 | Goldsinny-wrasse | 4      |

  Scenario: Review Extracted Information-06: Leaving Commodity details without saving keeps the saved commodities
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    And I add commodity code "03021400", species "Atlantic salmon" and weight "2"
    And I save and continue
    And I am taken to Supporting documents
    And I upload the supporting document "catch-certificate.pdf" and wait for it to be uploaded
    And I save and continue
    And I am taken to review extracted information
    When I select Change for the commodity details
    And I remove commodity code "03019985" with species "Rock cook"
    And I add commodity code "03022400", species "Turbot" and weight "3"
    And I leave Commodity details without saving by following the Back link
    And I open the review extracted information page
    Then the review commodity table shows:
      | code     | species         | weight |
      | 03019985 | Rock cook       | 1      |
      | 03021400 | Atlantic salmon | 2      |

  Scenario: Review Extracted Information-07: The Back link returns to Supporting documents with the uploaded document listed
    Given I add commodity code "03019985", species "Rock cook" and weight "1"
    And I save and continue
    And I am taken to Supporting documents
    And I upload the supporting document "catch-certificate.pdf" and wait for it to be uploaded
    And I save and continue
    And I am taken to review extracted information
    When I follow the Back link from review to Supporting documents
    Then I am taken to Supporting documents
    And the documents listed are "catch-certificate.pdf"
    And the documents "catch-certificate.pdf" are uploaded
