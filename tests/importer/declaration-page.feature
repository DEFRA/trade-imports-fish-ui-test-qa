@importer
Feature: Declaration page - confirm your notification

  Background:
    Given I am signed in as "North Quay Importer"
    And I start a new import
    And I select the transport method "Ship or vessel" and save and continue
    And I have entered valid arrival details
    And I select a random non-EU country as the country of export
    And I enter the CHED reference "CHEDP.GB.2026.1234567"
    And I save and continue
    And I am redirected to commodity details
    And I add commodity code "03019985", species "Rock cook" and weight "1"
    And I save and continue
    And I am taken to Supporting documents
    And I upload the supporting document "catch-certificate.pdf" and wait for it to be uploaded
    And I save and continue
    And I am taken to review extracted information

  Scenario: Declaration-01: Save and continue from the review page opens the declaration
    When I save and continue
    Then I am on the declaration page
    And the page heading is "Confirm your notification"
    And the page caption is "Import notification"
    And the only checkbox is "I confirm the declaration above." and it is not ticked

  Scenario: Declaration-02: The Back link returns to the review page with the answers kept
    Given I save and continue
    When I follow the Back link from the declaration
    Then I am returned to the review page
    And the review commodity table shows:
      | code     | species   | weight |
      | 03019985 | Rock cook | 1      |

  Scenario: Declaration-03: Continuing without confirming the declaration shows an error
    Given I save and continue
    When I save and continue without confirming the declaration
    Then I remain on the declaration page
    And the error summary says "There is a problem"
    And the error summary says "Confirm the declaration before continuing"
    And the field error says "Confirm the declaration before continuing"

  Scenario: Declaration-04: A notification changed in another tab must be confirmed again
    Given I save and continue
    And in another tab I add commodity code "03019985", species "Goldsinny-wrasse" and weight "3" and save and continue
    When I confirm the declaration and submit
    Then I remain on the declaration page
    And the error summary says "The notification or declaration has changed. Check it and confirm the declaration again."
    And the field error says "The notification or declaration has changed. Check it and confirm the declaration again."

  Scenario: Declaration-05: Submitting the same notification from two tabs shows the confirmation in both
    Given I save and continue
    And I open the "declaration" page in another tab
    When I confirm the declaration and submit
    And I see the submission confirmation with my FIS reference
    And I confirm the declaration and submit in the other tab
    Then the other tab shows the confirmation for my submitted notification

  Scenario: Declaration-06: Opening the declaration without continuing from the review page returns to the review page
    When I open the "declaration" page by URL
    Then I am taken to review extracted information

  Scenario Outline: Declaration-07: A ticked declaration is not kept after going back to the review page
    Given I save and continue
    And I tick the declaration
    When I go back from the declaration using the <route>
    And I am returned to the review page
    And I save and continue
    Then I am on the declaration page
    And the only checkbox is "I confirm the declaration above." and it is not ticked

    Examples:
      | route          |
      | "Back link"    |
      | "browser Back" |
