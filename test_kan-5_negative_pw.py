"""
Playwright Test Script
Generated from Jira Story: KAN-5
Type: NEGATIVE
Summary: [Negative] Make Payment
"""
import pytest
import allure
from playwright.sync_api import Page, expect

# Forces Pytest to run this script in a visible browser (headed mode)
@pytest.fixture(scope="session")
def browser_type_launch_args(browser_type_launch_args):
    return {
        **browser_type_launch_args,
        "headless": False,
        "slow_mo": 500  # slows down clicks so you can watch what happens
    }

def test_kan_5_negative(page: Page):
    """
    Test Steps:
    # 1. Navigate to the application.
    # 2. Provide invalid, empty, or boundary inputs.
    # 3. Attempt to submit the form / trigger the action.
    """

    with allure.step("1. Navigate to the application"):
        page.goto("https://www.saucedemo.com/")
    
    with allure.step("2. Authenticate user"):
        page.locator("[data-test='username']").fill("standard_user")
        page.locator("[data-test='password']").fill("secret_sauce")
        page.locator("[data-test='login-button']").click()
    
    with allure.step("3. Add items to cart & proceed to checkout"):
        page.locator("[data-test='add-to-cart-sauce-labs-backpack']").click()
        page.locator(".shopping_cart_link").click()
        page.locator("[data-test='checkout']").click()
    
    with allure.step("4. Provide invalid/empty inputs for delivery"):
        # Intentionally leaving all fields blank to trigger form validation errors
        page.locator("[data-test='continue']").click()
    
    with allure.step("5. Verify Expected Result: Validation Error Rejects Request"):
        # Expecting the system to display an appropriate validation error and stop processing
        error_message = page.locator("[data-test='error']")
        expect(error_message).to_be_visible()
        expect(error_message).to_contain_text("Error: First Name is required")
