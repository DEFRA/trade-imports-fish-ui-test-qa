@importer
Feature: Transport details page

  # Runs before every scenario: opens the test sign-in page and signs in as the default
  # test user. Scenarios that need a different user sign in again as that user
  
  Background:
    Given I am signed in as "North Quay Importer"

  @db
  Scenario Outline: Transport Details-01: Each test user can select a transport method, save and move on
    Given I am signed in as "<user>"
    And I start a new import
    When I select the transport method "<method>" and save and continue
    Then I am on the consignment details page
    And the database holds 1 new notification
    And the database holds a draft for "<user>" with transport method "<method>"

    Examples:
      | user                     | method         |
      | North Quay Importer      | Ship or vessel |
      | Westhaven Importer       | Air freight    |
      | Harbourgate Import Agent | Road vehicle   |


  @db
  Scenario: Transport Details-02: Saving without a transport method shows an error
    Given I start a new import
    When I save and continue without selecting a transport method
    Then I am on the transport details page
    And the error summary says "Select how the consignment is being transported"
    And the field error says "Select how the consignment is being transported"
    And the database holds 0 new notifications


  Scenario: Transport Details-03: The page explains that transport details come from the uploaded documents
    Given I start a new import
    Then the page explains "documents you upload"


  Scenario: Transport Details-04: Only one transport method can be selected at a time
    Given I start a new import
    When I select the transport method "Ship or vessel"
    And I select the transport method "Air freight"
    Then only the transport method "Air freight" is selected


  @db
  Scenario: Transport Details-05: A saved transport method is still selected when the page is reopened
    Given I start a new import
    When I select the transport method "Air freight" and save and continue
    And I reopen the transport details page
    Then the transport method "Air freight" is selected
    And the database holds 1 new notification
    And the database holds a draft for "North Quay Importer" with transport method "Air freight"


  # Start another import without carrying over the saved method
  # A new import must be a new draft, so nothing carries over from the previous one
  @db
  Scenario: Transport Details-06: Starting another new import does not reuse the previous transport method
    Given I start a new import
    And I select the transport method "Ship or vessel" and save and continue
    When I start a new import
    Then no transport method is selected
    And the database holds 1 new notification
    And the database holds a draft for "North Quay Importer" with transport method "Ship or vessel"


  # Start now on the guidance page opens Transport details with no method selected
  # Goes to the guidance page directly instead of via the home page, then clicks Start now
  @db
  Scenario: Transport Details-07: Start now from the guidance page always creates a new draft
    Given I start a new import
    And I select the transport method "Road vehicle" and save and continue
    When I open the guidance page
    And I click Start now
    Then no transport method is selected
    And the database holds 1 new notification
    And the database holds a draft for "North Quay Importer" with transport method "Road vehicle"


  # After clearing cookies and signing back in, a new import has no method selected
  # Clearing cookies removes the session, so signing in again is required
  @db
  Scenario: Transport Details-08: Clearing cookies starts a new draft
    Given I start a new import
    And I select the transport method "Road vehicle" and save and continue
    When I clear my cookies
    And I am signed in as "North Quay Importer"
    And I start a new import
    Then no transport method is selected
    And the database holds 1 new notification
    And the database holds a draft for "North Quay Importer" with transport method "Road vehicle"


  # After clearing cookies and signing back in, opening Transport details redirects to guidance
  # With no draft, going directly to transport details redirects to the guidance page
  @db
  Scenario: Transport Details-09: After clearing cookies, reopening transport details does not show the old draft
    Given I start a new import
    And I select the transport method "Road vehicle" and save and continue
    When I clear my cookies
    And I am signed in as "North Quay Importer"
    And I reopen the transport details page
    Then I am on the guidance page
    And the database holds 1 new notification
    And the database holds a draft for "North Quay Importer" with transport method "Road vehicle"


  # Signing back in as the same user restores the saved method, and a later save replaces it
  # Going straight to the URL (not through Start now) is what picks up the existing draft
  @db
  Scenario: Transport Details-10: Signing out and back in as the same user keeps the draft, and changes update it
    Given I start a new import
    And I select the transport method "Ship or vessel" and save and continue
    And the database holds a draft for "North Quay Importer" with transport method "Ship or vessel"
    When I sign out
    And I am signed in as "North Quay Importer"
    And I reopen the transport details page
    Then the transport method "Ship or vessel" is selected
    When I select the transport method "Road vehicle" and save and continue
    And I reopen the transport details page
    Then the transport method "Road vehicle" is selected
    And the database holds 1 new notification
    And the database holds a draft for "North Quay Importer" with transport method "Road vehicle"


  @db
  Scenario: Transport Details-11: A different user signing in does not see the previous user's draft
    Given I start a new import
    And I select the transport method "Ship or vessel" and save and continue
    When I sign out
    And I am signed in as "Westhaven Importer"
    And I reopen the transport details page
    Then I am on the guidance page
    And the database holds 1 new notification
    And the database holds a draft for "North Quay Importer" with transport method "Ship or vessel"


  # Unlike reopening by URL, Start now after signing back in shows no selected method
  # Pressing Start now after signing back in starts a new draft instead of reusing the old one
  @db
  Scenario: Transport Details-12: Start now after signing back in creates a new draft
    Given I start a new import
    And I select the transport method "Ship or vessel" and save and continue
    When I sign out
    And I am signed in as "North Quay Importer"
    And I open the guidance page
    And I click Start now
    Then no transport method is selected
    And the database holds 1 new notification
    And the database holds a draft for "North Quay Importer" with transport method "Ship or vessel"


  # Reopening Transport details in the first tab shows the method saved in the second tab
  # Tab 1 is the test's main tab. "In another tab" steps use tab 2, opened in the same browser session
  # Steps without a tab mentioned (such as reopening the page) always use tab 1
  # Going straight to the URL in tab 1 shows the draft tab 2 saved, not the one tab 1 saved
  @db
  Scenario: Transport Details-13: Starting a new import in another tab makes the first tab use the current draft
    Given I start a new import
    And I select the transport method "Ship or vessel" and save and continue
    When I start a new import in another tab
    And I select the transport method "Air freight" and save and continue in the other tab
    And I reopen the transport details page
    Then the transport method "Air freight" is selected
    And the database holds 2 new notifications
    And the database holds a draft for "North Quay Importer" with transport method "Ship or vessel"
    And the database holds a draft for "North Quay Importer" with transport method "Air freight"