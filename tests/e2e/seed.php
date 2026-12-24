<?php
/**
 * Seed one sample menu and page per browser for the Playwright tests.
 * Run only inside a disposable WordPress test installation via WP-CLI.
 */
if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	exit;
}
if ( ! getenv( 'ABMM_DISPOSABLE_TEST' ) ) {
	WP_CLI::error( 'Set ABMM_DISPOSABLE_TEST=1 to confirm this is a disposable site.' );
}

// Test-only locale switches for RTL and long-translation checks.
wp_mkdir_p( WPMU_PLUGIN_DIR );
copy( __DIR__ . '/mu-plugins/abmm-test-locale.php', WPMU_PLUGIN_DIR . '/abmm-test-locale.php' );

$data = ABMM_Data::instance();
foreach ( array( 'chromium', 'firefox', 'webkit' ) as $browser ) {
	$id = $data->create_from_starter();
	if ( ! is_string( $id ) ) {
		WP_CLI::error( "Could not create the {$browser} menu." );
	}
	$slug = 'e2e-' . $browser;
	$existing = get_page_by_path( $slug );
	if ( $existing ) {
		wp_delete_post( $existing->ID, true );
	}
	$page = wp_insert_post(
		array(
			'post_type'    => 'page',
			'post_status'  => 'publish',
			'post_title'   => 'E2E ' . $browser,
			'post_name'    => $slug,
			// Full width, like a real header: the starter's site name, links and
			// button do not fit a narrow content column and would switch to the
			// phone layout, which desktop tests cannot hover.
			'post_content' => '<!-- wp:group {"align":"full","layout":{"type":"default"}} --><div class="wp-block-group alignfull"><!-- wp:shortcode -->[ashbi_mega_menu id="' . $id . '"]<!-- /wp:shortcode --></div><!-- /wp:group --><!-- wp:paragraph --><p>Page content after the menu.</p><!-- /wp:paragraph -->',
		),
		true
	);
	if ( is_wp_error( $page ) ) {
		WP_CLI::error( $page->get_error_message() );
	}
	update_post_meta( $page, '_abmm_e2e_menu', $id );
	WP_CLI::log( "{$browser}: menu {$id}, page /?pagename={$slug}" );
}
// "Use as my main menu": a ready menu (real links, a dropdown and a logo title) the spec switches on and off.
$main_menu = $data->sanitize_menu(
	array(
		'title' => 'E2E main menu',
		'brand' => array( 'show' => true, 'title' => 'E2E Main Brand', 'url' => home_url( '/' ) ),
		'items' => array(
			array( 'id' => 'mm-home', 'type' => 'link', 'label' => 'Home', 'url' => home_url( '/' ) ),
			array(
				'id'         => 'mm-products',
				'type'       => 'mega',
				'label'      => 'Products',
				'mega_style' => 'features',
				'links'      => array(
					array( 'id' => 'mm-one', 'label' => 'First product', 'url' => home_url( '/?pagename=e2e-chromium' ) ),
					array( 'id' => 'mm-two', 'label' => 'Second product', 'url' => home_url( '/?pagename=e2e-firefox' ) ),
				),
			),
			array( 'id' => 'mm-about', 'type' => 'link', 'label' => 'About', 'url' => home_url( '/?pagename=e2e-webkit' ) ),
		),
	)
);
$main_menu_id = $data->create( 'E2E main menu' );
if ( ! is_string( $main_menu_id ) || true !== $data->save( $main_menu_id, $main_menu ) || empty( $data->readiness( $data->get( $main_menu_id ) )['ready'] ) ) {
	WP_CLI::error( 'Could not create a ready "E2E main menu".' );
}
delete_option( ABMM_Main_Menu::OPTION );
WP_CLI::log( "main menu: {$main_menu_id} (ready, not yet the main menu)" );

// Switching from Easy Mega Menu: its stored menus (it is not installed here),
// imported into classic mode, with Ashbi answering the old shortcode.
$emm_export = json_decode( (string) file_get_contents( dirname( __DIR__ ) . '/fixtures/emm/emm-export.json' ), true );
update_option( 'emm_menus', $emm_export['menus'] );
$emm_import = ABMM_EMM_Migration::instance()->import( true );
if ( is_wp_error( $emm_import ) ) {
	WP_CLI::error( $emm_import->get_error_message() );
}
update_option( ABMM_EMM_Migration::TAKEOVER_OPTION, true );
foreach ( array( 'e2e-classic' => '[easy_mega_menu id="main_nav"]', 'e2e-classic-ashbi' => '[ashbi_mega_menu id="main_nav"]' ) as $emm_slug => $emm_shortcode ) {
	$existing = get_page_by_path( $emm_slug );
	if ( $existing ) {
		wp_delete_post( $existing->ID, true );
	}
	$page = wp_insert_post(
		array(
			'post_type'    => 'page',
			'post_status'  => 'publish',
			'post_title'   => 'E2E ' . $emm_slug,
			'post_name'    => $emm_slug,
			'post_content' => '<!-- wp:group {"align":"full","layout":{"type":"default"}} --><div class="wp-block-group alignfull"><!-- wp:shortcode -->' . $emm_shortcode . '<!-- /wp:shortcode --></div><!-- /wp:group --><!-- wp:paragraph --><p>Page content after the menu.</p><!-- /wp:paragraph -->',
		),
		true
	);
	if ( is_wp_error( $page ) ) {
		WP_CLI::error( $page->get_error_message() );
	}
}
WP_CLI::log( 'classic: Easy Mega Menu menus imported; /?pagename=e2e-classic uses [easy_mega_menu]' );

// Family looks: a page per look and theme (shortcode look= and theme=), a Bold page
// with a light yellow accent, and an older-style menu that must look as before.
$abmm_e2e_page = static function ( $slug, $shortcode ) {
	$existing = get_page_by_path( $slug );
	if ( $existing ) {
		wp_delete_post( $existing->ID, true );
	}
	$page = wp_insert_post(
		array(
			'post_type'    => 'page',
			// Private: the browser tests are signed in, and the theme's page list stays short.
			'post_status'  => 'private',
			'post_title'   => 'E2E ' . $slug,
			'post_name'    => $slug,
			'post_content' => '<!-- wp:group {"align":"full","layout":{"type":"default"}} --><div class="wp-block-group alignfull"><!-- wp:shortcode -->' . $shortcode . '<!-- /wp:shortcode --></div><!-- /wp:group --><!-- wp:paragraph --><p>Page content after the menu.</p><!-- /wp:paragraph -->',
		),
		true
	);
	if ( is_wp_error( $page ) ) {
		WP_CLI::error( $page->get_error_message() );
	}
};
$abmm_family_menu = static function ( $title, $settings ) use ( $data ) {
	$id = $data->create_from_starter();
	if ( ! is_string( $id ) ) {
		WP_CLI::error( "Could not create the {$title} menu." );
	}
	$menu          = $data->get( $id );
	$menu['title'] = $title;
	$menu['brand'] = array_merge(
		$menu['brand'],
		array(
			'show'          => true,
			'title'         => 'E2E Family',
			'alt'           => 'E2E Family logo',
			'logo_url'      => includes_url( 'images/w-logo-blue.png' ),
			'logo_dark_url' => add_query_arg( 'abmm-dark', '1', includes_url( 'images/w-logo-blue.png' ) ),
		)
	);
	$menu['settings'] = array_merge( $menu['settings'], $settings );
	if ( true !== $data->save( $id, $menu ) ) {
		WP_CLI::error( "Could not save the {$title} menu." );
	}
	return $id;
};
$family_id = $abmm_family_menu( 'E2E family menu', array( 'look' => 'minimal', 'theme' => 'light', 'look_accent' => ABMM_Data::FAMILY_ACCENT ) );
foreach ( ABMM_Data::looks() as $look ) {
	foreach ( ABMM_Data::THEMES as $theme ) {
		$abmm_e2e_page( "e2e-look-{$look}-{$theme}", '[ashbi_mega_menu id="' . $family_id . '" look="' . $look . '" theme="' . $theme . '"]' );
	}
}
$yellow_id = $abmm_family_menu( 'E2E yellow menu', array( 'look' => 'bold', 'theme' => 'light', 'look_accent' => '#ffd400' ) );
foreach ( array( 'light', 'dark' ) as $theme ) {
	$abmm_e2e_page( "e2e-look-bold-yellow-{$theme}", '[ashbi_mega_menu id="' . $yellow_id . '" theme="' . $theme . '"]' );
}
// Kit 1.1.0: each new look with a light yellow accent, and Corners.
foreach ( array( 'glow', 'brutal', 'aura' ) as $look ) {
	foreach ( array( 'light', 'dark' ) as $theme ) {
		$abmm_e2e_page( "e2e-look-{$look}-yellow-{$theme}", '[ashbi_mega_menu id="' . $yellow_id . '" look="' . $look . '" theme="' . $theme . '"]' );
	}
}
// Kit 1.2.0: every Shadow and Font on every look.
foreach ( ABMM_Data::looks() as $look ) {
	foreach ( array( 'light', 'dark' ) as $theme ) {
		foreach ( array( 'none' => 'serif', 'soft' => 'grotesk', 'hard' => 'mono' ) as $shadow => $font ) {
			$abmm_e2e_page( "e2e-style-{$look}-{$theme}-{$shadow}", '[ashbi_mega_menu id="' . $family_id . '" look="' . $look . '" theme="' . $theme . '" shadow="' . $shadow . '" font="' . $font . '"]' );
		}
	}
}
$mono_id = $abmm_family_menu( 'E2E mono menu', array( 'look' => 'minimal', 'theme' => 'light', 'look_accent' => ABMM_Data::FAMILY_ACCENT, 'style' => array( 'font_family_mode' => 'mono' ) ) );
$abmm_e2e_page( 'e2e-font-twice', '[ashbi_mega_menu id="' . $mono_id . '"][ashbi_mega_menu id="' . $mono_id . '" font="theme"]' );
$hard_id = $abmm_family_menu( 'E2E transparent hard menu', array( 'look' => 'minimal', 'theme' => 'light', 'look_accent' => ABMM_Data::FAMILY_ACCENT, 'look_shadow' => 'hard', 'header_transparent' => true ) );
$abmm_e2e_page( 'e2e-shadow-transparent', '[ashbi_mega_menu id="' . $hard_id . '"]' );
// Not full width: a full-width panel runs edge to edge and is always square.
$corners_id = $abmm_family_menu( 'E2E corners menu', array( 'look' => 'brutal', 'theme' => 'light', 'look_accent' => ABMM_Data::FAMILY_ACCENT, 'corners' => 'round', 'full_width' => false ) );
$abmm_e2e_page( 'e2e-corners-round', '[ashbi_mega_menu id="' . $corners_id . '"]' );
$abmm_e2e_page( 'e2e-corners-sharp', '[ashbi_mega_menu id="' . $corners_id . '" look="aura" corners="sharp"]' );
$transparent_dark_id = $abmm_family_menu( 'E2E transparent dark menu', array( 'look' => 'minimal', 'theme' => 'dark', 'look_accent' => ABMM_Data::FAMILY_ACCENT, 'header_transparent' => true ) );
$abmm_e2e_page( 'e2e-transparent-dark', '[ashbi_mega_menu id="' . $transparent_dark_id . '"]' );
$transparent_bold_id = $abmm_family_menu( 'E2E transparent bold menu', array( 'look' => 'bold', 'theme' => 'light', 'look_accent' => ABMM_Data::FAMILY_ACCENT, 'header_transparent' => true ) );
$abmm_e2e_page( 'e2e-transparent-bold', '[ashbi_mega_menu id="' . $transparent_bold_id . '"]' );
$glass_colors_id = $abmm_family_menu( 'E2E glass colours menu', array( 'look' => 'glass', 'theme' => 'light', 'look_accent' => ABMM_Data::FAMILY_ACCENT, 'look_colors' => array( 'panel_bg' => '#ffe4e6', 'sidebar_bg' => '#fde68a' ) ) );
$abmm_e2e_page( 'e2e-glass-colors', '[ashbi_mega_menu id="' . $glass_colors_id . '"]' );
$older_id = $abmm_family_menu( 'E2E older menu', array_merge( ABMM_Data::design_presets()['soft']['values'], array( 'preset' => 'soft', 'look' => '', 'look_accent' => '' ) ) );
$abmm_e2e_page( 'e2e-older', '[ashbi_mega_menu id="' . $older_id . '"]' );
WP_CLI::log( "family looks: menu {$family_id} on /?pagename=e2e-look-<look>-<theme>, yellow {$yellow_id}, older {$older_id} on /?pagename=e2e-older" );

// Compatibility setups (CI "compat" job). Each places the chromium menu the way that setup would.
$setup   = (string) getenv( 'ABMM_E2E_SETUP' );
$menu_id = (string) get_post_meta( (int) get_page_by_path( 'e2e-chromium' )->ID, '_abmm_e2e_menu', true );
if ( '' === $menu_id ) {
	$menu_id = (string) array_key_last( $data->get_all() );
}
if ( 'classic' === $setup ) {
	// A classic theme: the menu as a widget in a widget area, plus the shortcode page.
	switch_theme( 'twentytwentyone' );
	if ( 'twentytwentyone' !== get_stylesheet() ) {
		WP_CLI::error( 'Could not activate Twenty Twenty-One.' );
	}
	update_option( 'widget_abmm_widget', array( 2 => array( 'title' => '', 'menu_id' => $menu_id ), '_multiwidget' => 1 ) );
	$sidebars = get_option( 'sidebars_widgets', array() );
	$sidebars['sidebar-1'] = array( 'abmm_widget-2' );
	update_option( 'sidebars_widgets', $sidebars );
	WP_CLI::log( "classic: Twenty Twenty-One, widget with menu {$menu_id} in sidebar-1" );
} elseif ( 'elementor' === $setup ) {
	// Elementor: a page built with Elementor's Shortcode widget, no plugin-specific integration.
	$existing = get_page_by_path( 'e2e-elementor' );
	if ( $existing ) {
		wp_delete_post( $existing->ID, true );
	}
	$page = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'E2E Elementor', 'post_name' => 'e2e-elementor', 'post_content' => '' ), true );
	$elementor = array(
		array(
			'id'       => 'abmmsec',
			'elType'   => 'section',
			'settings' => array( 'layout' => 'full_width' ),
			'elements' => array(
				array(
					'id'       => 'abmmcol',
					'elType'   => 'column',
					'settings' => array( '_column_size' => 100 ),
					'elements' => array(
						array( 'id' => 'abmmsc', 'elType' => 'widget', 'widgetType' => 'shortcode', 'settings' => array( 'shortcode' => '[ashbi_mega_menu id="' . $menu_id . '"]' ) ),
					),
				),
			),
		),
	);
	update_post_meta( $page, '_elementor_edit_mode', 'builder' );
	// "Elementor Full Width": theme header and footer, full-width content, as for a builder-made header.
	update_post_meta( $page, '_wp_page_template', 'elementor_header_footer' );
	update_post_meta( $page, '_elementor_template_type', 'wp-page' );
	update_post_meta( $page, '_elementor_version', defined( 'ELEMENTOR_VERSION' ) ? ELEMENTOR_VERSION : '3.0.0' );
	update_post_meta( $page, '_elementor_data', wp_slash( wp_json_encode( $elementor ) ) );
	WP_CLI::log( "elementor: page /?pagename=e2e-elementor with menu {$menu_id}" );

	// The native "Ashbi Mega Menu" widget, with an Elementor typography size and a dropdown height.
	$existing = get_page_by_path( 'e2e-elementor-widget' );
	if ( $existing ) {
		wp_delete_post( $existing->ID, true );
	}
	$widget_page = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'E2E Elementor widget', 'post_name' => 'e2e-elementor-widget', 'post_content' => '' ), true );
	$widget_data = array(
		array(
			'id'       => 'abmmwsec',
			'elType'   => 'section',
			'settings' => array( 'layout' => 'full_width' ),
			'elements' => array(
				array(
					'id'       => 'abmmwcol',
					'elType'   => 'column',
					'settings' => array( '_column_size' => 100 ),
					'elements' => array(
						array(
							'id'         => 'abmmwgt',
							'elType'     => 'widget',
							'widgetType' => 'ashbi-mega-menu',
							'settings'   => array(
								'menu_id'                   => $menu_id,
								'panel_height_mode'         => 'max',
								'panel_height'              => 300,
								'top_typography_typography' => 'custom',
								'top_typography_font_size'  => array( 'unit' => 'px', 'size' => 21, 'sizes' => array() ),
							),
						),
					),
				),
			),
		),
	);
	update_post_meta( $widget_page, '_elementor_edit_mode', 'builder' );
	update_post_meta( $widget_page, '_wp_page_template', 'elementor_header_footer' );
	update_post_meta( $widget_page, '_elementor_template_type', 'wp-page' );
	update_post_meta( $widget_page, '_elementor_version', defined( 'ELEMENTOR_VERSION' ) ? ELEMENTOR_VERSION : '3.0.0' );
	update_post_meta( $widget_page, '_elementor_data', wp_slash( wp_json_encode( $widget_data ) ) );
	WP_CLI::log( "elementor: widget page /?pagename=e2e-elementor-widget with menu {$menu_id}" );
} elseif ( 'cache' === $setup ) {
	// Page cache (Cache Enabler), script optimization (Autoptimize: aggregate,
	// minify and defer) and a persistent object cache (SQLite Object Cache).
	update_option( 'autoptimize_js', 'on' );
	update_option( 'autoptimize_js_aggregate', 'on' );
	update_option( 'autoptimize_js_defer_not_aggregate', '' );
	update_option( 'autoptimize_js_defer_inline', 'on' );
	update_option( 'autoptimize_css', 'on' );
	WP_CLI::log( 'cache: Cache Enabler, Autoptimize JS/CSS aggregation, object cache ' . ( wp_using_ext_object_cache() ? 'active' : 'NOT active' ) );
}

WP_CLI::success( 'Seeded browser test menus.' );
