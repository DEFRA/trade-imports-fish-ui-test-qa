@importer
Feature: Confirmation page - import notification submitted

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
    And I save and continue
    And I am on the declaration page

  Scenario: Confirmation-01: Confirming the declaration submits the notification and shows the FIS reference
    When I confirm the declaration and submit
    Then I see the submission confirmation with my FIS reference

  Scenario Outline: Confirmation-02: After submission, opening a journey page by URL shows the confirmation
    Given I confirm the declaration and submit
    And I see the submission confirmation with my FIS reference
    When I open the "<page>" page by URL
    Then I am shown the confirmation for my submitted notification

    Examples:
      | page                         |
      | transport details            |
      | consignment details          |
      | commodity details            |
      | review extracted information |
      | declaration                  |

  Scenario: Confirmation-03: After submission, browser Back returns to the confirmation
    Given I confirm the declaration and submit
    And I see the submission confirmation with my FIS reference
    When I go back in the browser
    Then I am shown the confirmation for my submitted notification

  Scenario Outline: Confirmation-04: Saving a page left open in another tab after submission shows the confirmation
    Given I open the "<page>" page in another tab
    And I confirm the declaration and submit
    And I see the submission confirmation with my FIS reference
    When I save and continue in the other tab
    Then the other tab shows the confirmation for my submitted notification

    Examples:
      | page                         |
      | transport details            |
      | consignment details          |
      | commodity details            |
      | review extracted information |

  Scenario: Confirmation-05: Refreshing the confirmation keeps the same FIS reference
    Given I confirm the declaration and submit
    And I see the submission confirmation with my FIS reference
    When I refresh the page
    Then I am shown the confirmation for my submitted notification

  # Confirmed with the BA on 23/12: the submitted confirmation stays available
  # after a new import starts (it previously returned 404)
  Scenario: Confirmation-06: Starting a new import after submission starts an empty draft and keeps the confirmation
    Given I confirm the declaration and submit
    And I see the submission confirmation with my FIS reference
    When I start a new import
    Then no transport method is selected
    When I open the confirmation page of my submitted notification by URL
    Then I am shown the confirmation for my submitted notification
