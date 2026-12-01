@inspector
Feature: Inspector home page

  Scenario: Inspector home page opens
    Given I am signed in as an inspector "Aren Valtoris-Okafor"
    Given I am on the inspector home page
    Then the inspector home page URL is shown

  Scenario: Another inspector can sign in
    Given I am signed in as an inspector "Sefa Quillan-Mirabeau"
    Given I am on the inspector home page
    Then the inspector home page URL is shown

  Scenario: User without access gets 403 error
    Given I am on the inspector sign in page
    When I try to sign in as "Rowan Teskaya"
    Then I see a 403 forbidden error