@inspector
Feature: Inspector home page

  Scenario Outline: Inspector home page opens after signing in
    Given I am signed in to the inspector service as "<user>"
    When I am on the inspector home page
    Then I am redirected to the inspector dashboard

    Examples:
      | user                  |
      | Aren Valtoris-Okafor  |
      | Sefa Quillan-Mirabeau |
