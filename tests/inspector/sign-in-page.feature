@inspector
Feature: Inspector sign-in

  Background:
    Given I am on the inspector sign in page

  Scenario: Inspector lands on the dashboard after signing in
    When I try to sign in as "Aren Valtoris-Okafor"
    Then I am redirected to the inspector dashboard

  Scenario: Another inspector can sign in
    When I try to sign in as "Sefa Quillan-Mirabeau"
    Then I am redirected to the inspector dashboard

  Scenario: User without access gets 403 error
    When I try to sign in as "Rowan Teskaya"
    Then I see a 403 forbidden error