@importer
Feature: Guidance page

  Background:
    Given I am signed in as "North Quay Importer"

  Scenario: Guidance Page-01: Guidance page shows its heading
    Given I open the guidance page
    Then I am on the guidance page
    And the page heading is "Submit your seafood import notification"


  @db
  Scenario: Guidance Page-02: Start now from the guidance page
    Given I open the guidance page
    When I click Start now
    Then I am on the transport details page
    And the database holds 0 new notifications