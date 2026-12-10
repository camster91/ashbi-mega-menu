<?php
/**
 * Admin panel: list + visual mega menu builder.
 *
 * @package Ashbi_Mega_Menu
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class ABMM_Admin {

	/**
	 * Per-administrator, per-site setup guide state: array( 'dismissed' => bool, 'verified' => bool ).
	 * Stored as a user option, so on multisite each site keeps its own.
	 */
	const SETUP_GUIDE_META = 'abmm_setup_guide';

	/**
	 * @var ABMM_Admin|null
	 */
	private static $instance = null;

	/**
	 * @return ABMM_Admin
	 */
	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	private function __construct() {
		add_action( 'admin_menu', array( $this, 'register_menu' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue' ) );
		add_action( 'wp_ajax_abmm_save_menu', array( $this, 'ajax_save_menu' ) );
		add_action( 'admin_post_abmm_data_policy', array( $this, 'handle_data_policy' ) );
		add_action( 'wp_ajax_abmm_delete_menu', array( $this, 'ajax_delete_menu' ) );
		add_action( 'wp_ajax_abmm_create_menu', array( $this, 'ajax_create_menu' ) );
		add_action( 'wp_ajax_abmm_duplicate_menu', array( $this, 'ajax_duplicate_menu' ) );
		add_action( 'wp_ajax_abmm_export_menu', array( $this, 'ajax_export_menu' ) );
		add_action( 'wp_ajax_abmm_import_menu', array( $this, 'ajax_import_menu' ) );
		add_action( 'wp_ajax_abmm_get_menu', array( $this, 'ajax_get_menu' ) );
		add_action( 'wp_ajax_abmm_import_nav_menu', array( $this, 'ajax_import_nav_menu' ) );
		add_action( 'wp_ajax_abmm_preview_markup', array( $this, 'ajax_preview_markup' ) );
		add_action( 'wp_ajax_abmm_onboarding', array( $this, 'ajax_onboarding' ) );
		add_action( 'wp_ajax_abmm_setup_guide', array( $this, 'ajax_setup_guide' ) );
		add_action( 'wp_ajax_abmm_set_main_menu', array( $this, 'ajax_set_main_menu' ) );
		add_action( 'wp_ajax_abmm_unset_main_menu', array( $this, 'ajax_unset_main_menu' ) );
		add_action( 'wp_ajax_abmm_menu_references', array( $this, 'ajax_menu_references' ) );
		add_action( 'wp_ajax_abmm_restore_menu', array( $this, 'ajax_restore_menu' ) );
		add_action( 'wp_ajax_abmm_permanently_delete_menu', array( $this, 'ajax_permanently_delete_menu' ) );
		add_action( 'wp_ajax_abmm_menu_versions', array( $this, 'ajax_menu_versions' ) );
		add_action( 'wp_ajax_abmm_restore_menu_version', array( $this, 'ajax_restore_menu_version' ) );
		add_action( 'admin_post_abmm_save_modules', array( $this, 'save_modules' ) );
	}

	/** Save optional module visibility. */
	public function save_modules() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to manage plugin modules.', 'ashbi-mega-menu' ) );
		}
		check_admin_referer( 'abmm_save_modules' );
		update_option( ABMM_CONTEXTUAL_NAV_OPTION, isset( $_POST['contextual_navigation'] ) ? '1' : '0', false );
		wp_safe_redirect( admin_url( 'admin.php?page=ashbi-mega-menu&modules-updated=1' ) );
		exit;
	}

	/**
	 * Register admin pages.
	 */
	public function register_menu() {
		add_menu_page(
			__( 'Ashbi Mega Menu', 'ashbi-mega-menu' ),
			__( 'Mega Menu', 'ashbi-mega-menu' ),
			'manage_options',
			'ashbi-mega-menu',
			array( $this, 'render_page' ),
			'dashicons-menu-alt3',
			58
		);
	}

	/**
	 * Wording and links for the editor's guide (assets/js/admin-guide.js). A step or
	 * hint left out here is left out of the guide.
	 *
	 * @return array
	 */
	private function guide_data() {
		return array(
			'docsUrl' => 'https://github.com/camster91/ashbi-mega-menu/blob/main/docs/',
			'labels'  => array(
				'next'      => __( 'Next', 'ashbi-mega-menu' ),
				'back'      => __( 'Back', 'ashbi-mega-menu' ),
				'skip'      => __( 'Skip', 'ashbi-mega-menu' ),
				'done'      => __( 'Done', 'ashbi-mega-menu' ),
				'close'     => __( 'Close', 'ashbi-mega-menu' ),
				'readMore'  => __( 'Read more', 'ashbi-mega-menu' ),
				'newTab'    => __( '(opens in a new tab)', 'ashbi-mega-menu' ),
				/* translators: 1: current step number, 2: total number of steps. */
				'stepCount' => __( 'Step %1$d of %2$d', 'ashbi-mega-menu' ),
				/* translators: %s: the name of a feature, such as Advanced settings. */
				'whatsThis' => __( 'What\'s this? %s', 'ashbi-mega-menu' ),
			),
			'steps'   => array(
				'links' => array(
					'title' => __( 'Add your links', 'ashbi-mega-menu' ),
					'body'  => __( 'Add the pages you want in your menu. Drag them, or use the ⋯ menu on a row, to put them in order.', 'ashbi-mega-menu' ),
				),
				'save'  => array(
					'title' => __( 'Save your work', 'ashbi-mega-menu' ),
					'body'  => __( 'Press Save to keep your changes. If this menu is already on your site, saving updates it right away.', 'ashbi-mega-menu' ),
				),
				'place' => array(
					'title' => __( 'Put it on your site', 'ashbi-mega-menu' ),
					'body'  => __( 'Open Place to see the easiest way to add this menu to your site.', 'ashbi-mega-menu' ),
				),
				'check' => array(
					'title' => __( 'Check it on your site', 'ashbi-mega-menu' ),
					'body'  => __( 'Open Check for a short list of things to try on your site. Then you are done.', 'ashbi-mega-menu' ),
				),
			),
			'hints'   => array(
				'advanced' => array(
					'title' => __( 'Advanced settings', 'ashbi-mega-menu' ),
					'body'  => __( 'Most people never need these. Use them to fine-tune colors, fonts and sizes.', 'ashbi-mega-menu' ),
				),
			),
		);
	}

	/**
	 * What "Match my site" fills in: the theme's accent, corners and light or
	 * dark background (whichever it has), and the message to show.
	 *
	 * @return array<string, string>
	 */
	private function site_match() {
		$match = abmmk_kit_site_match();
		return array_merge(
			array_intersect_key( $match, array_flip( $match['found'] ) ),
			array( 'notice' => abmmk_kit_site_match_notice( $match, array( 'accent', 'corners', 'theme' ) ) )
		);
	}

	/**
	 * Enqueue admin assets.
	 *
	 * @param string $hook Current admin page hook.
	 */
	public function enqueue( $hook ) {
		$is_builder_page = 'toplevel_page_ashbi-mega-menu' === $hook;
		$is_product_page = 0 === strpos( $hook, 'mega-menu_page_ashbi-mega-menu-' );
		if ( ! $is_builder_page && ! $is_product_page ) {
			return;
		}

		wp_enqueue_style(
			'abmm-admin',
			ABMM_PLUGIN_URL . 'assets/css/admin.css',
			array(),
			ABMM_VERSION
		);
		wp_enqueue_style( 'abmm-brand-admin', ABMM_PLUGIN_URL . 'assets/css/brand-admin.css', array( 'abmm-admin' ), ABMM_VERSION );
		if ( ! $is_builder_page ) {
			return;
		}

		wp_enqueue_media();
		wp_enqueue_style( 'wp-color-picker' );
		wp_enqueue_script( 'wplink' );
		wp_enqueue_style( 'editor-buttons' );
		wp_enqueue_script( 'abmm-menu-search-preview', ABMM_PLUGIN_URL . 'assets/js/frontend.js', array(), ABMM_VERSION, true );
		wp_localize_script( 'abmm-menu-search-preview', 'abmmRuntime', array( 'adminPreview' => true, 'searchStrings' => abmm_menu_search_strings() ) );

		wp_enqueue_script( 'abmm-preview-canvas', ABMM_PLUGIN_URL . 'assets/js/preview-canvas.js', array(), ABMM_VERSION, true );
		wp_enqueue_script( 'abmm-admin-advanced', ABMM_PLUGIN_URL . 'assets/js/admin-advanced.js', array( 'wp-i18n' ), ABMM_VERSION, true );
		wp_enqueue_style( 'abmm-admin-guide', ABMM_PLUGIN_URL . 'assets/css/admin-guide.css', array( 'abmm-admin' ), ABMM_VERSION );
		wp_enqueue_script( 'abmm-admin-guide', ABMM_PLUGIN_URL . 'assets/js/admin-guide.js', array(), ABMM_VERSION, true );
		wp_localize_script( 'abmm-admin-guide', 'abmmGuide', $this->guide_data() );
		wp_enqueue_script(
			'abmm-admin',
			ABMM_PLUGIN_URL . 'assets/js/admin.js',
			array( 'jquery', 'jquery-ui-sortable', 'wp-color-picker', 'wplink', 'wp-i18n', 'abmm-menu-search-preview', 'abmm-preview-canvas', 'abmm-admin-advanced' ),
			ABMM_VERSION,
			true
		);
		wp_set_script_translations( 'abmm-admin-advanced', 'ashbi-mega-menu', ABMM_PLUGIN_DIR . 'languages' );
		wp_set_script_translations( 'abmm-admin', 'ashbi-mega-menu', ABMM_PLUGIN_DIR . 'languages' );

		$icons = ABMM_Icons::instance();

		wp_localize_script(
			'abmm-admin',
			'abmmAdmin',
			array(
				'ajaxUrl'   => admin_url( 'admin-ajax.php' ),
				'nonce'     => wp_create_nonce( 'abmm_admin' ),
				'icons'     => $icons->all(),
				'iconLabels'=> $icons->labels(),
				'importMaxBytes' => ABMM_Import_Export::MAX_IMPORT_BYTES,
				'importMaxLabel' => size_format( ABMM_Import_Export::MAX_IMPORT_BYTES ),
				'restUrl'   => rest_url( ABMM_Import_Export::REST_NAMESPACE ),
				'restNonce' => wp_create_nonce( 'wp_rest' ),
				'userId'    => get_current_user_id(),
				// The shared kit lists of looks, corners and shadows, as [ value, label, hint ] rows.
				'looks'     => abmmk_kit_options( 'looks' ),
				'corners'   => abmmk_kit_options( 'corners' ),
				'shadows'   => abmmk_kit_options( 'shadows' ),
				'fontStacks' => array(
					'serif'   => abmmk_kit_font_stack( 'serif' ),
					'grotesk' => abmmk_kit_font_stack( 'grotesk' ),
					'mono'    => abmmk_kit_font_stack( 'mono' ),
				),
				// "Match my site": what the theme says, filled in when the button is clicked.
				'match'     => $this->site_match(),
				// The phone and tablet previews load the live stylesheet and script
				// in a frame at the device width, so its media queries apply.
				'previewAssets' => array(
					'css'     => add_query_arg( 'ver', ABMM_VERSION, ABMM_PLUGIN_URL . 'assets/css/frontend.css' ),
					// Family looks: the shared kit, then the looks (as on the site).
					'kitCss'   => add_query_arg( 'ver', ABMM_VERSION, ABMM_PLUGIN_URL . 'assets/ashbi-ui/front.css' ),
					'looksCss' => add_query_arg( 'ver', ABMM_VERSION, ABMM_PLUGIN_URL . 'assets/css/looks.css' ),
					'js'      => add_query_arg( 'ver', ABMM_VERSION, ABMM_PLUGIN_URL . 'assets/js/frontend.js' ),
					'runtime' => array( 'publicDistribution' => defined( 'ABMM_PUBLIC_DISTRIBUTION' ) && ABMM_PUBLIC_DISTRIBUTION, 'searchStrings' => abmm_menu_search_strings() ),
				),
				'strings'   => array(
					'saved'           => __( 'Menu saved successfully!', 'ashbi-mega-menu' ),
					'savedState'      => __( 'All changes saved.', 'ashbi-mega-menu' ),
					'cacheCleared'    => __( 'Site cache cleared.', 'ashbi-mega-menu' ),
					'cacheFailed'     => __( 'The site cache could not be cleared. Clear it yourself so visitors see this change.', 'ashbi-mega-menu' ),
					'lookConfirm'     => __( 'This menu is on your site. Changing its look changes what visitors see as soon as you save. Change it?', 'ashbi-mega-menu' ),
					'unsavedState'    => __( 'Unsaved changes.', 'ashbi-mega-menu' ),
					'savingState'     => __( 'Saving…', 'ashbi-mega-menu' ),
					'retrySave'       => __( 'Retry save', 'ashbi-mega-menu' ),
					'saveError'       => __( 'Could not save. Your changes are still unsaved.', 'ashbi-mega-menu' ),
					'loadMalformed'   => __( 'The menu data was incomplete or malformed. Reload to try again. Your stored content was not changed.', 'ashbi-mega-menu' ),
					'loadIncompatible'=> __( 'This menu uses an incompatible data format. Update the plugin or restore a compatible export before editing. Your stored content was not changed.', 'ashbi-mega-menu' ),
					'newMenu'         => __( 'New Mega Menu', 'ashbi-mega-menu' ),
					'menuName'        => __( 'Menu name', 'ashbi-mega-menu' ),
					'createMenu'      => __( 'Create menu', 'ashbi-mega-menu' ),
					'duplicateError'  => __( 'The menu could not be duplicated.', 'ashbi-mega-menu' ),
					'cancel'          => __( 'Cancel', 'ashbi-mega-menu' ),
					'untitled'        => __( 'Untitled', 'ashbi-mega-menu' ),
					'addLink'         => __( 'Add link', 'ashbi-mega-menu' ),
					'copyShortcode'   => __( 'Shortcode copied!', 'ashbi-mega-menu' ),
					'copyError'       => __( 'Automatic copy failed. The shortcode is selected below; press Ctrl+C or Command+C.', 'ashbi-mega-menu' ),
					'creatingMenu'    => __( 'Creating menu…', 'ashbi-mega-menu' ),
					'createError'     => __( 'The menu could not be created. Check your connection and permissions, then try again.', 'ashbi-mega-menu' ),
					'deleteError'     => __( 'The menu could not be deleted. Nothing was removed. Try again.', 'ashbi-mega-menu' ),
					'archiveMenu'     => __( 'Archive menu', 'ashbi-mega-menu' ),
					'archiveChecking' => __( 'Checking placements…', 'ashbi-mega-menu' ),
					/* translators: %1$s: menu title. */
					'archiveConfirmTitle' => __( 'Archive “%1$s”?', 'ashbi-mega-menu' ),
					/* translators: 1: number of block placements, 2: number of widget placements, 3: number of shortcodes in pages, 4: number of page builder or Easy Mega Menu shortcode placements. */
					'archivePlacements' => __( 'Where it is used: %1$d blocks, %2$d widgets, %3$d shortcodes, %4$d in page builders or older shortcodes.', 'ashbi-mega-menu' ),
					'archiveConfirm'  => __( 'Archive and keep recoverable', 'ashbi-mega-menu' ),
					'archiveSuccess'  => __( 'Menu archived. It can be restored below.', 'ashbi-mega-menu' ),
					'restoreSuccess'  => __( 'Menu restored with its original ID.', 'ashbi-mega-menu' ),
					'conflictError'   => __( 'This menu changed on the server. Your unsaved changes are kept in this browser. Reload or export them before continuing.', 'ashbi-mega-menu' ),
					'uploadIcon'      => __( 'Upload custom icon', 'ashbi-mega-menu' ),
					'categoryTitle'   => __( 'Category title', 'ashbi-mega-menu' ),
					'categoryDesc'    => __( 'Short description', 'ashbi-mega-menu' ),
					'panelTitle'      => __( '"See all" link text (optional)', 'ashbi-mega-menu' ),
					'panelTitleHelp'  => __( 'Shown at the bottom of this category\'s panel. Add a link to make it clickable.', 'ashbi-mega-menu' ),
					'panelTitleHint'  => __( 'e.g. See all products', 'ashbi-mega-menu' ),
					'linkLabel'       => __( 'Link label', 'ashbi-mega-menu' ),
					'linkUrl'         => __( 'Search or type URL', 'ashbi-mega-menu' ),
					'selectLink'      => __( 'Select / edit link', 'ashbi-mega-menu' ),
					'dragHint'        => __( 'Drag to reorder', 'ashbi-mega-menu' ),
					'moveUp'          => __( 'Move up', 'ashbi-mega-menu' ),
					'moveDown'        => __( 'Move down', 'ashbi-mega-menu' ),
					/* translators: %s: name of the item being moved. */
					'moveUpLabel'     => __( 'Move %s up', 'ashbi-mega-menu' ),
					/* translators: %s: name of the item being moved. */
					'moveDownLabel'   => __( 'Move %s down', 'ashbi-mega-menu' ),
					/* translators: %s: name of the item being moved. */
					'positionControls' => __( '%s position controls', 'ashbi-mega-menu' ),
					'exportSuccess'   => __( 'Menu exported successfully!', 'ashbi-mega-menu' ),
					'exportError'     => __( 'Export failed.', 'ashbi-mega-menu' ),
					'importSuccess'   => __( 'Menu imported successfully!', 'ashbi-mega-menu' ),
					'importError'     => __( 'Import failed. Check the file format.', 'ashbi-mega-menu' ),
					'importInvalid'   => __( 'Invalid JSON file.', 'ashbi-mega-menu' ),
					'importPreview'   => __( 'Review these changes before importing:', 'ashbi-mega-menu' ),
					'importConfirm'   => __( 'Confirm Import', 'ashbi-mega-menu' ),
					'importCancel'    => __( 'Cancel', 'ashbi-mega-menu' ),
					'draftStale' => __( 'These unsaved changes are based on an older saved version. Download a copy before continuing. You can restore them for review, but saving stays off: discard them to load the latest saved version, then reapply the changes you want.', 'ashbi-mega-menu' ),
					'draftAvailable' => __( 'Restore these unsaved changes, or discard them and continue with the saved version. If you carry on editing without restoring, your new changes replace them.', 'ashbi-mega-menu' ),
					'checkName' => __( 'Add a menu name.', 'ashbi-mega-menu' ),
					/* translators: %s: item number, label, count, or formatted file size. */
					'checkLabel' => __( 'Add a label to top menu item %s.', 'ashbi-mega-menu' ),
					/* translators: %s: mega menu label. */
					'checkMega' => __( 'Add at least one labelled link with a real destination to %s.', 'ashbi-mega-menu' ),
					'thisMega' => __( 'this mega menu', 'ashbi-mega-menu' ),
					/* translators: %s: duplicated label. */
					'checkDuplicate' => __( 'Rename duplicate top menu item "%s".', 'ashbi-mega-menu' ),
					'checkDestination' => __( 'Add at least one labelled item with a real destination.', 'ashbi-mega-menu' ),
					'checkCta' => __( 'Add a label and a link to the button, or turn the button off.', 'ashbi-mega-menu' ),
					/* translators: %s: the start of a menu item label. */
					'checkLong' => __( 'Shorten "%s" so it fits in the menu bar.', 'ashbi-mega-menu' ),
					/* translators: %s: link label. */
					'checkUrl' => __( 'Check the link for "%s". It does not look like a web address.', 'ashbi-mega-menu' ),
					'checkBrand' => __( 'Add a logo image or site title, or turn off "Show logo".', 'ashbi-mega-menu' ),
					'checkLogo' => __( 'Check the logo image link. It does not look like a web address.', 'ashbi-mega-menu' ),
					'logoBroken' => __( 'Logo image not found', 'ashbi-mega-menu' ),
					'checkPassed' => __( 'Ready to place.', 'ashbi-mega-menu' ),
					'placementUnsaved' => __( 'You have unsaved changes. Save first: the shortcode shows the saved version.', 'ashbi-mega-menu' ),
					'placementDraft' => __( 'This menu still has items in its checklist. You can place it, but fix those first.', 'ashbi-mega-menu' ),
					'importing' => __( 'Importing…', 'ashbi-mega-menu' ),
					'preparingImport' => __( 'Preparing preview…', 'ashbi-mega-menu' ),
					/* translators: %s: item number, label, count, or formatted file size. */
					'importTooLarge' => __( 'The import file exceeds the %s limit.', 'ashbi-mega-menu' ),
					'backupLoading'   => __( 'Loading backups…', 'ashbi-mega-menu' ),
					'backupLoadError' => __( 'Backups could not be loaded.', 'ashbi-mega-menu' ),
					/* translators: 1: backup date, 2: number of menus. */
					'backupSummary'   => __( '%1$s — menus: %2$s', 'ashbi-mega-menu' ),
					'backupExport'    => __( 'Export backup', 'ashbi-mega-menu' ),
					'backupRestore'   => __( 'Restore backup', 'ashbi-mega-menu' ),
					'backupGuidance'  => __( 'Export a backup before restoring. Restore replaces every current menu.', 'ashbi-mega-menu' ),
					'backupEmpty'     => __( 'No backups are available yet.', 'ashbi-mega-menu' ),
					'backupExportError' => __( 'Backup export failed.', 'ashbi-mega-menu' ),
					'backupExported'  => __( 'Backup exported. Keep the downloaded JSON file for recovery.', 'ashbi-mega-menu' ),
					'backupConfirmWarning' => __( 'Replace ALL current menus with this backup? Current menus will be backed up first. Published placements may change. Export your current menus before continuing.', 'ashbi-mega-menu' ),
					'backupConfirm'   => __( 'Replace menus with backup', 'ashbi-mega-menu' ),
					'backupRestoring' => __( 'Restoring backup…', 'ashbi-mega-menu' ),
					'backupRestoreError' => __( 'Backup restore failed. Reload backups before retrying.', 'ashbi-mega-menu' ),
					'backupRestored'  => __( 'Backup restored. Reloading menus…', 'ashbi-mega-menu' ),
				),
			)
		);

		add_action( 'admin_footer', array( $this, 'print_link_dialog' ) );
	}

	/**
	 * Output the core Insert/Edit Link dialog markup.
	 */
	public function print_link_dialog() {
		if ( ! class_exists( '_WP_Editors', false ) ) {
			require_once ABSPATH . WPINC . '/class-wp-editor.php';
		}
		\_WP_Editors::wp_link_dialog();
	}

	/**
	 * Render the admin app shell.
	 */
	public function render_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}

		$data    = ABMM_Data::instance();
		$menus   = $data->get_all();
		$archives = $data->get_archived();
		$readiness = array();
		foreach ( $menus as $menu_id => $menu_data ) {
			$readiness[ $menu_id ] = $data->readiness( $menu_data );
		}
		$user_id = get_current_user_id();
		if ( ! empty( $menus ) && $user_id && ! get_user_meta( $user_id, ABMM_ONBOARDING_META, true ) ) {
			update_user_meta( $user_id, ABMM_ONBOARDING_META, 'returning-user' );
		}
		$show_onboarding = empty( $menus ) && ( ! $user_id || ! get_user_meta( $user_id, ABMM_ONBOARDING_META, true ) );
		$placement_recommendation = $this->placement_recommendation();
		$setup_guide              = $this->setup_guide_state( $menus, $readiness );
		$main_menu_state          = ABMM_Main_Menu::instance()->state();
		$onboarding_pages         = $show_onboarding ? get_pages( array( 'sort_column' => 'menu_order,post_title', 'post_status' => 'publish', 'number' => 200 ) ) : array();
		$contextual_navigation_enabled = abmm_contextual_navigation_enabled();
		$placements = array();
		foreach ( array_keys( $menus ) as $menu_id ) {
			$placements[ $menu_id ] = $this->reference_summary( (string) $menu_id );
		}
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only selection/filter; admin capability is checked and output is escaped.
		$edit_id = isset( $_GET['edit'] ) ? sanitize_text_field( wp_unslash( $_GET['edit'] ) ) : '';

		if ( '' !== $edit_id && isset( $menus[ $edit_id ] ) ) {
			include ABMM_PLUGIN_DIR . 'admin/views/builder.php';
		} else {
			include ABMM_PLUGIN_DIR . 'admin/views/list.php';
		}
	}

	/**
	 * AJAX: preview or import a classic WordPress navigation menu.
	 *
	 * Preview is a dry run. Import converts the menu again on the server and
	 * stores it as a new draft; it never trusts converted data from the browser
	 * and never changes the source menu or any theme location.
	 */
	public function ajax_import_nav_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();

		// "term:ID" is a classic menu, "navigation:ID" a Site Editor navigation.
		$source = isset( $_POST['source'] ) ? sanitize_text_field( wp_unslash( $_POST['source'] ) ) : '';
		if ( '' === $source && isset( $_POST['term_id'] ) ) {
			$source = 'term:' . absint( wp_unslash( $_POST['term_id'] ) );
		}
		$mode   = isset( $_POST['mode'] ) && 'import' === sanitize_key( wp_unslash( $_POST['mode'] ) ) ? 'import' : 'preview';
		$store  = ABMM_Data::instance();
		if ( preg_match( '/^navigation:(\d+)$/', $source, $match ) ) {
			$result = $store->import_from_navigation_post( (int) $match[1] );
		} elseif ( preg_match( '/^term:(\d+)$/', $source, $match ) ) {
			$result = $store->import_from_nav_menu( (int) $match[1] );
		} else {
			$result = new WP_Error( 'abmm_nav_menu_missing', __( 'Choose a menu to import.', 'ashbi-mega-menu' ) );
		}
		if ( is_wp_error( $result ) ) {
			wp_send_json_error( array( 'message' => $result->get_error_message() ), 400 );
		}

		$data = array(
			'title'   => $result['menu']['title'],
			'summary' => $this->nav_import_summary( $result['menu'] ),
			'report'  => $result['report'],
		);
		if ( 'import' === $mode ) {
			$id = $store->create_from_import( $result['menu'] );
			if ( is_wp_error( $id ) ) {
				wp_send_json_error( array( 'message' => $id->get_error_message() ), 500 );
			}
			$data['id']       = $id;
			$data['edit_url'] = admin_url( 'admin.php?page=ashbi-mega-menu&edit=' . rawurlencode( $id ) );
		}
		wp_send_json_success( $data );
	}

	/**
	 * A short outline of a converted menu for the import preview.
	 *
	 * @param array $menu Converted menu.
	 * @return array
	 */
	private function nav_import_summary( $menu ) {
		$summary = array();
		foreach ( $menu['items'] ?? array() as $item ) {
			$row = array(
				'label'      => (string) ( $item['label'] ?? '' ),
				'type'       => (string) ( $item['type'] ?? 'link' ),
				'categories' => array(),
			);
			foreach ( $item['categories'] ?? array() as $cat ) {
				$count = 0;
				foreach ( $cat['groups'] ?? array() as $group ) {
					$count += count( $group['links'] ?? array() );
				}
				$row['categories'][] = array( 'title' => (string) ( $cat['title'] ?? '' ), 'links' => $count );
			}
			$row['columns_only'] = ! empty( $item['hide_category_bar'] );
			$summary[] = $row;
		}
		return $summary;
	}

	/**
	 * Render unsaved menu data with the live markup for the device preview.
	 * Nothing is stored: the data is sanitized like a save and rendered.
	 */
	public function ajax_preview_markup() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();

		$id  = isset( $_POST['menu_id'] ) ? sanitize_key( wp_unslash( $_POST['menu_id'] ) ) : '';
		$raw = isset( $_POST['menu_data'] ) ? wp_unslash( $_POST['menu_data'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Decoded below and passed through sanitize_menu() before rendering.
		if ( ! is_string( $raw ) || '' === trim( $raw ) ) {
			wp_send_json_error( array( 'message' => __( 'Invalid menu data.', 'ashbi-mega-menu' ) ), 400 );
		}
		if ( strlen( $raw ) > ABMM_Import_Export::MAX_MENU_BYTES ) {
			wp_send_json_error( array( 'message' => __( 'Menu data exceeds the 1 MB limit.', 'ashbi-mega-menu' ) ), 413 );
		}
		$data = json_decode( $raw, true, 32 );
		if ( JSON_ERROR_NONE !== json_last_error() || ! is_array( $data ) ) {
			wp_send_json_error( array( 'message' => __( 'Invalid menu data.', 'ashbi-mega-menu' ) ), 400 );
		}

		$menu = ABMM_Data::instance()->sanitize_menu( $data );
		if ( class_exists( 'ABMM_Classic' ) && ABMM_Classic::is_classic( $menu ) ) {
			// Classic menus preview with their own markup and assets, as on the site.
			$classic = ABMM_Classic::instance();
			wp_send_json_success(
				array(
					'html'   => $classic->render_preview( $menu, '' !== $id ? $id : 'preview' ),
					'assets' => $classic->preview_assets( $menu, '' !== $id ? $id : 'preview' ),
				)
			);
		}
		$preview_id = '' !== $id ? $id : 'preview';
		$response   = array( 'html' => ABMM_Frontend::instance()->render_preview( $menu, $preview_id ) );
		$style_css  = class_exists( 'ABMM_Style' ) ? ABMM_Style::css( $menu['settings']['style'] ?? array(), ABMM_Style::scope( $preview_id, 'abmm' ), 'abmm' ) : '';
		if ( '' !== $style_css ) {
			// Fonts and dropdown height in the phone and tablet frames.
			$response['assets'] = array( 'inlineCss' => $style_css );
		}
		wp_send_json_success( $response );
	}

	/**
	 * AJAX: save menu.
	 */
	/**
	 * Save the choice to delete all plugin data when the plugin is deleted.
	 */
	public function handle_data_policy() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to change this setting.', 'ashbi-mega-menu' ), '', array( 'response' => 403 ) );
		}
		check_admin_referer( 'abmm_data_policy' );
		update_option( ABMM_DELETE_DATA_OPTION, ! empty( $_POST['delete_data'] ), false );
		wp_safe_redirect( admin_url( 'admin.php?page=ashbi-mega-menu&abmm_data_policy=saved#abmm-data-panel' ) );
		exit;
	}

	public function ajax_save_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();

		$id  = isset( $_POST['menu_id'] ) ? sanitize_text_field( wp_unslash( $_POST['menu_id'] ) ) : '';
		$raw = isset( $_POST['menu_data'] ) ? wp_unslash( $_POST['menu_data'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Structured input is validated and sanitized field by field before persistence; upload paths are verified with is_uploaded_file().
		if ( ! is_string( $raw ) || '' === trim( $raw ) ) {
			wp_send_json_error( array( 'message' => __( 'Invalid menu data.', 'ashbi-mega-menu' ) ), 400 );
		}
		if ( strlen( $raw ) > ABMM_Import_Export::MAX_MENU_BYTES ) {
			wp_send_json_error( array( 'message' => __( 'Menu data exceeds the 1 MB limit.', 'ashbi-mega-menu' ) ), 413 );
		}
		$data = json_decode( $raw, true, 32 );

		if ( JSON_ERROR_NONE !== json_last_error() || ! is_array( $data ) ) {
			wp_send_json_error( array( 'message' => __( 'Invalid menu data.', 'ashbi-mega-menu' ) ), 400 );
		}

		$store    = ABMM_Data::instance();
		$menus    = $store->get_all();
		$current  = $menus[ $id ] ?? null;
		$revision = isset( $_POST['base_revision'] ) ? sanitize_text_field( wp_unslash( $_POST['base_revision'] ) ) : '';
		if ( '' === $revision ) {
			wp_send_json_error( array( 'message' => __( 'Reload this menu before saving so changes are not overwritten.', 'ashbi-mega-menu' ) ), 400 );
		}
		if ( ! $current ) {
			wp_send_json_error( array( 'message' => __( 'This menu no longer exists.', 'ashbi-mega-menu' ) ), 404 );
		}
		if ( $revision && ! hash_equals( $store->revision( $current ), $revision ) ) {
			wp_send_json_error(
				array(
					'message'  => __( 'This menu changed on the server. Your unsaved changes were not overwritten.', 'ashbi-mega-menu' ),
					'conflict' => true,
					'revision' => $store->revision( $current ),
				),
				409
			);
		}

		$saved = $store->save_if_revision( $id, $data, $revision );
		if ( is_wp_error( $saved ) ) {
			$error_data = $saved->get_error_data();
			if ( 'abmm_menu_conflict' === $saved->get_error_code() ) {
				wp_send_json_error(
					array(
						'message'  => $saved->get_error_message(),
						'conflict' => true,
						'revision' => is_array( $error_data ) ? ( $error_data['revision'] ?? '' ) : '',
					),
					409
				);
			}
			if ( 'abmm_menu_not_found' === $saved->get_error_code() ) {
				wp_send_json_error( array( 'message' => $saved->get_error_message() ), 404 );
			}
			wp_send_json_error( array( 'message' => $saved->get_error_message() ), 503 );
		}
		if ( ! $saved ) {
			wp_send_json_error( array( 'message' => __( 'Database save failed.', 'ashbi-mega-menu' ) ), 500 );
		}
		$saved_menus = $store->get_all();
		$saved_menu  = $saved_menus[ $id ] ?? $data;
		if ( ! hash_equals( $store->revision( $saved_menu ), $revision ) ) {
			// Best effort: a full history must never fail the save it follows.
			$store->remember_version( $id, $current );
		}
		wp_send_json_success(
			array(
				'message'   => 'saved',
				'revision'  => $store->revision( $saved_menu ),
				'readiness' => $store->readiness( $saved_menu ),
				'sample'    => ! empty( $saved_menu['starter_source'] ),
				// True when the page cache was cleared, false when that failed, null with no cache.
				'cache_cleared' => class_exists( 'ABMM_Cache' ) ? ABMM_Cache::instance()->flush() : null,
			)
		);
	}

	/**
	 * AJAX: delete menu.
	 */
	public function ajax_delete_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();

		$id = isset( $_POST['menu_id'] ) ? sanitize_text_field( wp_unslash( $_POST['menu_id'] ) ) : '';
		if ( '' === $id ) {
			wp_send_json_error( array( 'message' => 'Missing ID' ), 400 );
		}

		$result = ABMM_Data::instance()->archive( $id );
		if ( is_wp_error( $result ) ) {
			wp_send_json_error( array( 'message' => $result->get_error_message() ), 'abmm_archive_conflict' === $result->get_error_code() ? 409 : 503 );
		}
		if ( ! $result ) {
			wp_send_json_error( array( 'message' => __( 'The menu was not archived. Nothing was removed.', 'ashbi-mega-menu' ) ), 500 );
		}
		wp_send_json_success( array( 'message' => __( 'Menu archived. It can be restored below.', 'ashbi-mega-menu' ) ) );
	}

	/**
	 * AJAX: fetch a verified menu for load recovery.
	 */
	public function ajax_get_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();
		$id   = isset( $_POST['menu_id'] ) ? sanitize_text_field( wp_unslash( $_POST['menu_id'] ) ) : '';
		$data        = ABMM_Data::instance();
		$stored_menu = $data->get_all()[ $id ] ?? null;
		$menu        = $data->get( $id );
		if ( ! $stored_menu || ! $menu ) {
			wp_send_json_error( array( 'message' => __( 'The stored menu could not be found.', 'ashbi-mega-menu' ) ), 404 );
		}
		wp_send_json_success(
			array(
				'menu'      => $menu,
				'revision'  => $data->revision( $stored_menu ),
				'readiness' => $data->readiness( $menu ),
			)
		);
	}

	/**
	 * AJAX: complete or dismiss first-run onboarding.
	 */
	public function ajax_onboarding() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();
		$choice = isset( $_POST['choice'] ) ? sanitize_key( wp_unslash( $_POST['choice'] ) ) : '';
		$data   = ABMM_Data::instance();
		$id     = '';
		if ( 'blank' === $choice ) {
			$id = $data->create( __( 'New Mega Menu', 'ashbi-mega-menu' ) );
		} elseif ( 'starter' === $choice ) {
			$id = $data->create_from_starter();
		} elseif ( 'pages' === $choice ) {
			$page_ids = isset( $_POST['page_ids'] ) && is_array( $_POST['page_ids'] ) ? array_map( 'absint', wp_unslash( $_POST['page_ids'] ) ) : array();
			$id       = $data->create_from_pages( $page_ids );
			if ( is_wp_error( $id ) && 'abmm_no_pages' === $id->get_error_code() ) {
				wp_send_json_error( array( 'message' => $id->get_error_message() ), 400 );
			}
		} elseif ( 'dismiss' !== $choice ) {
			wp_send_json_error( array( 'message' => __( 'Choose a valid first-run option.', 'ashbi-mega-menu' ) ), 400 );
		}
		if ( is_wp_error( $id ) ) {
			wp_send_json_error( array( 'message' => $id->get_error_message() ), 503 );
		}
		if ( in_array( $choice, array( 'blank', 'starter', 'pages' ), true ) && ! $id ) {
			wp_send_json_error( array( 'message' => __( 'The first menu could not be created.', 'ashbi-mega-menu' ) ), 500 );
		}
		update_user_meta( get_current_user_id(), ABMM_ONBOARDING_META, $choice );
		// A menu made from pages already has links, so the guide needs telling it is new.
		$new_mark = 'pages' === $choice ? '&abmm_new=1' : '';
		wp_send_json_success(
			array(
				'id'  => $id,
				'url' => $id ? admin_url( 'admin.php?page=ashbi-mega-menu&edit=' . rawurlencode( $id ) . $new_mark ) : admin_url( 'admin.php?page=ashbi-mega-menu' ),
			)
		);
	}

	/**
	 * Whether Appearance → Widgets uses the block editor (WordPress 5.8+ unless
	 * the Classic Widgets plugin or a theme turns it off).
	 *
	 * @return bool
	 */
	public static function uses_block_widgets() {
		return function_exists( 'wp_use_widgets_block_editor' ) && wp_use_widgets_block_editor();
	}

	/**
	 * The safest placement for the active theme.
	 *
	 * @return array { method: block|widget|shortcode, label, steps }
	 */
	public function placement_recommendation() {
		if ( function_exists( 'wp_is_block_theme' ) && wp_is_block_theme() ) {
			return array(
				'method' => 'block',
				'label'  => __( 'Block in your Header', 'ashbi-mega-menu' ),
				'steps'  => __( 'Your theme is a block theme. In Appearance → Editor, open the Header template part, add the Ashbi Mega Menu block next to the existing Navigation block and pick your menu.', 'ashbi-mega-menu' ),
			);
		}
		global $wp_registered_sidebars;
		if ( current_theme_supports( 'widgets' ) && ! empty( $wp_registered_sidebars ) ) {
			return array(
				'method' => 'widget',
				'label'  => __( 'Widget', 'ashbi-mega-menu' ),
				// The block widget editor offers the block; the classic widget is hidden there.
				'steps'  => self::uses_block_widgets()
					? __( 'Your theme has widget areas. In Appearance → Widgets, add the Ashbi Mega Menu block to a header area if your theme has one. Otherwise paste the shortcode into a page or use the PHP helper in a child theme.', 'ashbi-mega-menu' )
					: __( 'Your theme has widget areas. In Appearance → Widgets, add the "Ashbi Mega Menu (classic widget)" widget to a header area if your theme has one. Otherwise paste the shortcode into a page or use the PHP helper in a child theme.', 'ashbi-mega-menu' ),
			);
		}
		return array(
			'method' => 'shortcode',
			'label'  => __( 'Shortcode or PHP', 'ashbi-mega-menu' ),
			'steps'  => __( 'Your theme has no block header or widget areas. Paste the shortcode into a page or page builder, or ask a developer to call abmm_render_menu() in a child theme header.', 'ashbi-mega-menu' ),
		);
	}

	/**
	 * Setup guide progress for the current administrator.
	 *
	 * Create, edit and place are read from the site so they stay true; only
	 * "checked on the live site" and hiding the guide are stored per user.
	 *
	 * @param array $menus     Active menus.
	 * @param array $readiness Readiness per menu ID.
	 * @return array
	 */
	public function setup_guide_state( $menus, $readiness ) {
		$stored = get_user_option( self::SETUP_GUIDE_META, get_current_user_id() );
		$stored = is_array( $stored ) ? $stored : array();
		$ready  = '';
		foreach ( $readiness as $menu_id => $result ) {
			if ( ! empty( $result['ready'] ) ) {
				$ready = (string) $menu_id;
				break;
			}
		}
		$placed = '';
		// "Use as my main menu" places it; checking it on the site stays its own step.
		$main = class_exists( 'ABMM_Main_Menu' ) ? ABMM_Main_Menu::instance()->status() : array( 'active' => false );
		if ( ! empty( $main['active'] ) && isset( $menus[ $main['menu_id'] ] ) ) {
			$placed = (string) $main['menu_id'];
		}
		foreach ( '' !== $placed ? array() : array_keys( $menus ) as $menu_id ) {
			if ( $this->reference_summary( (string) $menu_id )['known'] > 0 ) {
				$placed = (string) $menu_id;
				break;
			}
		}
		$first = $menus ? (string) array_key_first( $menus ) : '';
		$steps = array(
			'create' => ! empty( $menus ),
			'edit'   => '' !== $ready,
			// Theme files and page builders can't be detected; checking it live counts.
			'place'  => '' !== $placed || ! empty( $stored['verified'] ),
			'verify' => ! empty( $stored['verified'] ),
		);
		return array(
			'steps'     => $steps,
			'complete'  => ! in_array( false, $steps, true ),
			'dismissed' => ! empty( $stored['dismissed'] ),
			'menu_id'   => '' !== $placed ? $placed : ( '' !== $ready ? $ready : $first ),
		);
	}

	/**
	 * AJAX: make a menu the theme's main menu ("Use as my main menu").
	 */
	public function ajax_set_main_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();
		$menu_id = isset( $_POST['menu_id'] ) && is_string( $_POST['menu_id'] ) ? sanitize_text_field( wp_unslash( $_POST['menu_id'] ) ) : '';
		$result  = ABMM_Main_Menu::instance()->set_from_request( $menu_id, get_current_user_id() );
		if ( is_wp_error( $result ) ) {
			wp_send_json_error( array( 'message' => $result->get_error_message() ), 400 );
		}
		wp_send_json_success( $result + array( 'message' => __( 'Visitors now see this menu in your theme\'s main menu spot.', 'ashbi-mega-menu' ) ) );
	}

	/**
	 * AJAX: undo "Use as my main menu", so the theme's own menu shows again.
	 */
	public function ajax_unset_main_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();
		wp_send_json_success( ABMM_Main_Menu::instance()->unset_from_request() + array( 'message' => __( 'Your theme\'s menu is back.', 'ashbi-mega-menu' ) ) );
	}

	/**
	 * AJAX: hide, reopen or tick the setup guide for the current administrator.
	 */
	public function ajax_setup_guide() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();
		$action = isset( $_POST['guide_action'] ) ? sanitize_key( wp_unslash( $_POST['guide_action'] ) ) : '';
		$state  = get_user_option( self::SETUP_GUIDE_META, get_current_user_id() );
		$state  = array_merge( array( 'dismissed' => false, 'verified' => false ), is_array( $state ) ? $state : array() );
		switch ( $action ) {
			case 'dismiss':
				$state['dismissed'] = true;
				break;
			case 'reopen':
				$state['dismissed'] = false;
				break;
			case 'verify':
				$state['verified'] = true;
				break;
			case 'unverify':
				$state['verified'] = false;
				break;
			default:
				wp_send_json_error( array( 'message' => __( 'Unknown setup guide action.', 'ashbi-mega-menu' ) ), 400 );
		}
		update_user_option( get_current_user_id(), self::SETUP_GUIDE_META, array( 'dismissed' => (bool) $state['dismissed'], 'verified' => (bool) $state['verified'] ) );
		wp_send_json_success( $state );
	}

	/**
	 * AJAX: return known placement references before archive.
	 */
	public function ajax_menu_references() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();
		$id = isset( $_POST['menu_id'] ) ? sanitize_text_field( wp_unslash( $_POST['menu_id'] ) ) : '';
		wp_send_json_success( $this->reference_summary( $id, true ) );
	}

	/**
	 * AJAX: list a menu's saved versions.
	 */
	public function ajax_menu_versions() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();
		$id    = isset( $_POST['menu_id'] ) ? sanitize_text_field( wp_unslash( $_POST['menu_id'] ) ) : '';
		$store = ABMM_Data::instance();
		$menu  = $store->get_all()[ $id ] ?? null;
		if ( ! $menu ) {
			wp_send_json_error( array( 'message' => __( 'This menu no longer exists.', 'ashbi-mega-menu' ) ), 404 );
		}
		$versions = $store->menu_versions( $id );
		foreach ( $versions as &$version ) {
			// Seconds, because two saves in one minute would otherwise read the same.
			$seconds_format         = preg_match( '/[GH]/', (string) get_option( 'time_format' ) ) ? 'H:i:s' : 'g:i:s a';
			$version['saved_label'] = wp_date( get_option( 'date_format' ) . ' ' . $seconds_format, $version['saved_at'] );
		}
		unset( $version );
		wp_send_json_success( array( 'revision' => $store->revision( $menu ), 'versions' => $versions ) );
	}

	/**
	 * AJAX: put a saved version back.
	 */
	public function ajax_restore_menu_version() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();
		$id       = isset( $_POST['menu_id'] ) ? sanitize_text_field( wp_unslash( $_POST['menu_id'] ) ) : '';
		$version  = isset( $_POST['version_id'] ) ? sanitize_text_field( wp_unslash( $_POST['version_id'] ) ) : '';
		$revision = isset( $_POST['base_revision'] ) ? sanitize_text_field( wp_unslash( $_POST['base_revision'] ) ) : '';
		$result   = ABMM_Data::instance()->restore_version( $id, $version, $revision );
		if ( is_wp_error( $result ) ) {
			wp_send_json_error( array( 'message' => $result->get_error_message() ), 'abmm_menu_conflict' === $result->get_error_code() ? 409 : 400 );
		}
		if ( ! $result ) {
			wp_send_json_error( array( 'message' => __( 'The saved version could not be restored. Nothing was changed.', 'ashbi-mega-menu' ) ), 500 );
		}
		wp_send_json_success( array( 'message' => __( 'Saved version restored. Your site now shows it wherever this menu is placed.', 'ashbi-mega-menu' ) ) );
	}

	/**
	 * AJAX: restore an archived menu.
	 */
	public function ajax_restore_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();
		$id = isset( $_POST['menu_id'] ) ? sanitize_text_field( wp_unslash( $_POST['menu_id'] ) ) : '';
		$result = ABMM_Data::instance()->restore( $id );
		if ( is_wp_error( $result ) ) {
			wp_send_json_error( array( 'message' => $result->get_error_message() ), 503 );
		}
		if ( ! $result ) {
			wp_send_json_error( array( 'message' => __( 'The menu could not be restored. Its ID may already be in use.', 'ashbi-mega-menu' ) ), 409 );
		}
		wp_send_json_success( array( 'message' => __( 'Menu restored with its original ID.', 'ashbi-mega-menu' ) ) );
	}

	/**
	 * AJAX: permanently remove an archived menu.
	 */
	public function ajax_permanently_delete_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();
		$id = isset( $_POST['menu_id'] ) ? sanitize_text_field( wp_unslash( $_POST['menu_id'] ) ) : '';
		$result = ABMM_Data::instance()->permanently_delete( $id );
		if ( is_wp_error( $result ) ) {
			wp_send_json_error( array( 'message' => $result->get_error_message() ), 503 );
		}
		if ( ! $result ) {
			wp_send_json_error( array( 'message' => __( 'Permanent deletion failed.', 'ashbi-mega-menu' ) ), 500 );
		}
		wp_send_json_success( array( 'message' => __( 'Archived menu permanently deleted. A backup was saved first.', 'ashbi-mega-menu' ) ) );
	}

	/**
	 * Count known block, widget and shortcode references, including page builder
	 * content and Easy Mega Menu shortcodes Ashbi answers. Theme templates and PHP
	 * calls cannot be discovered reliably.
	 *
	 * @param string $menu_id Menu ID.
	 * @param bool   $fresh   Skip the hourly cache of the page builder search.
	 * @return array
	 */
	private function reference_summary( $menu_id, $fresh = false ) {
		// Every plugin screen asks about every menu, and each answer searches all
		// content. Archive asks for fresh counts, and saving a post clears these.
		$cache = get_transient( 'abmm_menu_reference_summaries' );
		$cache = is_array( $cache ) ? $cache : array();
		if ( ! $fresh && isset( $cache[ $menu_id ] ) ) {
			return $cache[ $menu_id ];
		}

		$blocks     = 0;
		$widgets    = 0;
		$shortcodes = 0;
		$widget_options = get_option( 'widget_abmm_widget', array() );
		foreach ( is_array( $widget_options ) ? $widget_options : array() as $instance ) {
			if ( is_array( $instance ) && $menu_id === ( $instance['menu_id'] ?? '' ) ) {
				++$widgets;
			}
		}

		if ( function_exists( 'get_posts' ) && function_exists( 'parse_blocks' ) ) {
			$block_widgets = get_option( 'widget_block', array() );
			foreach ( is_array( $block_widgets ) ? $block_widgets : array() as $instance ) {
				if ( is_array( $instance ) && ! empty( $instance['content'] ) ) {
					$blocks += $this->count_menu_blocks( parse_blocks( $instance['content'] ), $menu_id );
				}
			}

			// Block-theme headers live in template parts, which 'any' leaves out.
			$post_types = array_merge( array_values( get_post_types( array( 'public' => true ) ) ), array( 'wp_template', 'wp_template_part', 'wp_block' ) );
			$posts = get_posts(
				array(
					'post_type'      => $post_types,
					'post_status'    => 'any',
					'posts_per_page' => -1,
					's'              => $menu_id,
				)
			);
			foreach ( $posts as $post ) {
				$blocks     += $this->count_menu_blocks( parse_blocks( $post->post_content ?? '' ), $menu_id );
				$shortcodes += $this->count_menu_shortcodes( (string) ( $post->post_content ?? '' ), $menu_id );
			}
		}

		$other = 0;
		if ( class_exists( 'ABMM_EMM_Migration' ) ) {
			$migration = ABMM_EMM_Migration::instance();
			// Ashbi answers old codes unless Easy Mega Menu is running.
			if ( ! ABMM_EMM_Migration::source_active() ) {
				if ( $migration->content_uses_shortcode( 'easy_mega_menu', (string) $menu_id, $fresh ) ) {
					++$other;
				}
			}
			// Post content is counted exactly above; this finds page builders and text widgets.
			if ( 0 === $blocks + $shortcodes && $migration->content_uses_shortcode( 'ashbi_mega_menu', (string) $menu_id, $fresh ) ) {
				++$other;
			}
			if ( $migration->elementor_widget_uses_menu( (string) $menu_id, $fresh ) ) {
				++$other;
			}
		}

		$summary = array(
			'blocks'     => $blocks,
			'widgets'    => $widgets,
			'shortcodes' => $shortcodes,
			'other'      => $other,
			'known'      => $blocks + $widgets + $shortcodes + $other,
			'warning'    => __( 'Menus placed in theme templates or PHP cannot be detected. If this one is placed there, that navigation will disappear without any error. Check them before archiving.', 'ashbi-mega-menu' ),
		);
		$cache[ $menu_id ] = $summary;
		set_transient( 'abmm_menu_reference_summaries', $cache, 5 * MINUTE_IN_SECONDS );
		return $summary;
	}


	/**
	 * Count [ashbi_mega_menu id="…"] shortcodes for one menu in post content.
	 *
	 * @param string $content Post content.
	 * @param string $menu_id Menu ID.
	 * @return int
	 */
	private function count_menu_shortcodes( $content, $menu_id ) {
		if ( false === strpos( $content, '[ashbi_mega_menu' ) || ! function_exists( 'get_shortcode_regex' ) ) {
			return 0;
		}
		$count = 0;
		if ( preg_match_all( '/' . get_shortcode_regex( array( 'ashbi_mega_menu' ) ) . '/', $content, $matches, PREG_SET_ORDER ) ) {
			foreach ( $matches as $match ) {
				$atts = shortcode_parse_atts( $match[3] );
				if ( is_array( $atts ) && isset( $atts['id'] ) && (string) $menu_id === (string) $atts['id'] ) {
					++$count;
				}
			}
		}
		return $count;
	}

	/**
	 * Recursively count menu blocks.
	 *
	 * @param array  $blocks  Parsed blocks.
	 * @param string $menu_id Menu ID.
	 * @return int
	 */
	private function count_menu_blocks( $blocks, $menu_id ) {
		$count = 0;
		foreach ( $blocks as $block ) {
			if ( 'ashbi-mega-menu/mega-menu' === ( $block['blockName'] ?? '' ) && $menu_id === ( $block['attrs']['menuId'] ?? '' ) ) {
				++$count;
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				$count += $this->count_menu_blocks( $block['innerBlocks'], $menu_id );
			}
		}
		return $count;
	}

	/**
	 * AJAX: create menu.
	 */
	public function ajax_create_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();

		$title = isset( $_POST['title'] ) ? sanitize_text_field( wp_unslash( $_POST['title'] ) ) : '';
		$id    = ABMM_Data::instance()->create( $title );
		if ( is_wp_error( $id ) ) {
			wp_send_json_error( array( 'message' => $id->get_error_message() ), 503 );
		}
		if ( false === $id || '' === $id ) {
			wp_send_json_error( array( 'message' => __( 'Database create failed.', 'ashbi-mega-menu' ) ), 500 );
		}

		wp_send_json_success(
			array(
				'id'  => $id,
				'url' => admin_url( 'admin.php?page=ashbi-mega-menu&edit=' . rawurlencode( $id ) ),
			)
		);
	}

	/**
	 * AJAX: duplicate a menu and open its independent copy.
	 */
	public function ajax_duplicate_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();
		$id     = isset( $_POST['menu_id'] ) ? sanitize_key( wp_unslash( $_POST['menu_id'] ) ) : '';
		$new_id = ABMM_Data::instance()->duplicate( $id );
		if ( is_wp_error( $new_id ) ) {
			wp_send_json_error( array( 'message' => $new_id->get_error_message() ), 400 );
		}
		wp_send_json_success( array( 'id' => $new_id, 'url' => admin_url( 'admin.php?page=ashbi-mega-menu&edit=' . rawurlencode( $new_id ) ) ) );
	}

	/**
	 * AJAX: export a single menu as JSON.
	 */
	public function ajax_export_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();

		$id = isset( $_POST['menu_id'] ) ? sanitize_text_field( wp_unslash( $_POST['menu_id'] ) ) : '';
		if ( '' === $id ) {
			wp_send_json_error( array( 'message' => 'Missing ID' ), 400 );
		}

		$data = ABMM_Import_Export::instance()->export_single_menu( $id );
		if ( is_wp_error( $data ) ) {
			wp_send_json_error( array( 'message' => $data->get_error_message() ), 404 );
		}

		wp_send_json_success( array( 'json' => wp_json_encode( $data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES ) ) );
	}

	/**
	 * AJAX: import a single menu from JSON file upload.
	 */
	public function ajax_import_menu() {
		check_ajax_referer( 'abmm_admin', 'nonce' );
		$this->verify_ajax();

		if ( ! isset( $_FILES['import_file'] ) || ! is_array( $_FILES['import_file'] ) ) {
			wp_send_json_error( array( 'message' => __( 'No file uploaded or upload error.', 'ashbi-mega-menu' ) ), 400 );
		}

		$file = $_FILES['import_file']; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Structured input is validated and sanitized field by field before persistence; upload paths are verified with is_uploaded_file().
		// A single PHP upload has string paths and integer size/error metadata.
		// Reject nested/multi-file fields before any sanitizer or filesystem call.
		if ( ! isset( $file['name'], $file['size'], $file['error'], $file['tmp_name'] )
			|| ! is_string( $file['name'] ) || ! is_string( $file['tmp_name'] )
			|| ! is_int( $file['size'] ) || ! is_int( $file['error'] )
			|| UPLOAD_ERR_OK !== $file['error'] ) {
			wp_send_json_error( array( 'message' => __( 'Invalid upload metadata.', 'ashbi-mega-menu' ) ), 400 );
		}
		$mode = isset( $_POST['mode'] ) ? sanitize_text_field( wp_unslash( $_POST['mode'] ) ) : 'merge';

		if ( ! in_array( $mode, array( 'merge', 'replace', 'copy' ), true ) ) {
			$mode = 'merge';
		}

		$filename = sanitize_file_name( $file['name'] );
		$size     = $file['size'];
		if ( 'json' !== strtolower( pathinfo( $filename, PATHINFO_EXTENSION ) ) ) {
			wp_send_json_error( array( 'message' => __( 'Choose a .json export file.', 'ashbi-mega-menu' ) ), 400 );
		}
		if ( $size <= 0 || $size > ABMM_Import_Export::MAX_IMPORT_BYTES ) {
			wp_send_json_error( array( 'message' => sprintf( /* translators: %s: maximum formatted import size. */ __( 'The import file is empty or exceeds the %s limit.', 'ashbi-mega-menu' ), size_format( ABMM_Import_Export::MAX_IMPORT_BYTES ) ) ), 400 );
		}
		$tmp = $file['tmp_name'] ?? '';
		if ( ! is_string( $tmp ) || ! is_uploaded_file( $tmp ) ) {
			wp_send_json_error( array( 'message' => __( 'Invalid upload.', 'ashbi-mega-menu' ) ), 400 );
		}
		$raw = file_get_contents( $tmp, false, null, 0, ABMM_Import_Export::MAX_IMPORT_BYTES + 1 );
		if ( false === $raw || strlen( $raw ) > ABMM_Import_Export::MAX_IMPORT_BYTES ) {
			wp_send_json_error( array( 'message' => __( 'The import file could not be read safely.', 'ashbi-mega-menu' ) ), 400 );
		}
		$payload = json_decode( $raw, true, 32 );

		if ( JSON_ERROR_NONE !== json_last_error() || ! is_array( $payload ) ) {
			wp_send_json_error( array( 'message' => __( 'Invalid JSON file.', 'ashbi-mega-menu' ) ), 400 );
		}

		$exporter = ABMM_Import_Export::instance();
		$errors   = $exporter->validate_payload( $payload );

		if ( ! empty( $errors ) ) {
			wp_send_json_error( array( 'message' => implode( ' ', $errors ) ), 400 );
		}

		if ( ! empty( $_POST['preview'] ) ) {
			$preview = $exporter->preview_import( $payload, $mode );
			if ( is_wp_error( $preview ) ) {
				wp_send_json_error( array( 'message' => $preview->get_error_message() ), 400 );
			}
			wp_send_json_success( array( 'preview' => $preview ) );
		}

		$result = $exporter->import_json( $payload, $mode );

		if ( is_wp_error( $result ) ) {
			wp_send_json_error( array( 'message' => $result->get_error_message() ), 400 );
		}

		wp_send_json_success( array( 'results' => $result ) );
	}

	/**
	 * Verify nonce and capability.
	 */
	private function verify_ajax() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( array( 'message' => 'Forbidden' ), 403 );
		}
	}
}
