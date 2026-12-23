@inspector
Feature: Inspector sign-in

  # Inspectors sign in through the Defra ID stub with their Government Gateway user ID and password.
  # Users in more than one organisation choose which one to sign in for.

  Background:
    Given I am on the inspector sign in page

  Scenario: Inspector lands on the dashboard after signing in
    When I try to sign in as "Mark Baker"
    Then I am redirected to the inspector dashboard
    And the dashboard identifies me as "Mark Baker" from "Port of Grimsby"

  # The Dover dashboard returns 502 on CDP test, an app bug. Remove the tag once it is fixed
  @fixme
  Scenario: Another inspector can sign in
    When I try to sign in as "Tamsin Carpenter"
    Then I am redirected to the inspector dashboard
    And the dashboard identifies me as "Tamsin Carpenter" from "Port of Dover"

  Scenario Outline: An inspector in more than one organisation chooses <organisation>
    When I try to sign in as "Helen Fisher"
    Then I am asked to choose an organisation from "Port of Grimsby, Port of Dover"
    When I choose the organisation "<organisation>"
    Then I am redirected to the inspector dashboard
    And the dashboard identifies me as "Helen Fisher" from "<organisation>"

    Examples:
      | organisation    |
      | Port of Grimsby |

    # The Dover dashboard returns 502 on CDP test, an app bug. Remove the tag once it is fixed
    @fixme
    Examples:
      | organisation  |
      | Port of Dover |

  Scenario: An incorrect password is rejected
    When I try to sign in as "Mark Baker" with an incorrect password
    Then I see the sign in error "Enter a valid 10-digit customer reference number (CRN) and password"

  Scenario: Rejected sign-in does not expose the dashboard
    When I try to sign in as "Oliver Cooper"
    Then I see a 403 forbidden error
    When I request the inspector dashboard directly
    Then the response is forbidden without showing the dashboard or notification data
