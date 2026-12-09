@importer
Feature: Guidance page

  Background:
    Given I am signed in as "North Quay Importer"

  # Guidance Page-01 — the guidance page is headed "Submit your seafood import notification"
  Scenario: Guidance page shows its heading
    Given I open the guidance page
    Then I am on the guidance page
    And the page heading is "Submit your seafood import notification"


  # Guidance Page-02 — Start now takes the importer to Transport details
  Scenario: Start now from the guidance page
    Given I open the guidance page
    When I click Start now
    Then I am on the transport details page