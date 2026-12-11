@importer
Feature: Home page

  Background:
    Given I am signed in as "North Quay Importer"

  Scenario: Home Page-01: Home page loads
    Given I am on the importer home page
    Then the page title is "Import fish and fishery products | trade-imports-fish-importer-fe"

  @db
  Scenario: Home Page-02: Create a new import
    Given I am on the importer home page
    When I create a new import
    Then I am on the guidance page
    And the database holds 0 new notifications