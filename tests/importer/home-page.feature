@importer
Feature: Home page

  Background:
    Given I am signed in as "North Quay Importer"

  # Home Page-01 — the importer home page has the expected browser title
  Scenario: Home page loads
    Given I am on the importer home page
    Then the page title is "Import fish and fishery products | trade-imports-fish-importer-fe"


  # Home Page-02 — Create a new import opens the guidance page
  Scenario: Create a new import
    Given I am on the importer home page
    When I create a new import
    Then I am on the guidance page