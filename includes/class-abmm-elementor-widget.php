<?php
/**
 * The "Ashbi Mega Menu" Elementor widget. Required by ABMM_Elementor only
 * after Elementor has loaded, so \Elementor\Widget_Base exists.
 *
 * @package Ashbi_Mega_Menu
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use Elementor\Controls_Manager;
use Elementor\Group_Control_Typography;
use Elementor\Widget_Base;

class ABMM_Elementor_Widget extends Widget_Base {

	public function get_name() {
		return 'ashbi-mega-menu';
	}

	public function get_title() {
		return __( 'Ashbi Mega Menu', 'ashbi-mega-menu' );
	}

	public function get_icon() {
		return 'eicon-nav-menu';
	}

	public function get_categories() {
		return array( 'general' );
	}

	public function get_keywords() {
		return array( 'menu', 'mega menu', 'navigation', 'header', 'ashbi' );
	}

	/**
	 * Menus to choose from: ID => "Title (ID)".
	 *
	 * @return array<string,string>
	 */
	private function menu_options() {
		$options = array();
		foreach ( ABMM_Data::instance()->get_all() as $id => $menu ) {
			$title                    = (string) ( $menu['title'] ?? '' );
			$options[ (string) $id ] = '' !== $title ? $title . ' (' . $id . ')' : (string) $id;
		}
		return $options;
	}

	protected function register_controls() {
		$menus = $this->menu_options();

		$this->start_controls_section( 'abmm_content', array( 'label' => __( 'Menu', 'ashbi-mega-menu' ) ) );
		$this->add_control(
			'menu_id',
			array(
				'label'   => __( 'Menu', 'ashbi-mega-menu' ),
				'type'    => Controls_Manager::SELECT,
				'options' => $menus,
				'default' => (string) array_key_first( $menus ),
			)
		);
		if ( function_exists( 'abmm_contextual_navigation_enabled' ) && abmm_contextual_navigation_enabled() ) {
			$this->add_control(
				'context',
				array(
					'label'        => __( 'Show Product Navigation on product pages', 'ashbi-mega-menu' ),
					'type'         => Controls_Manager::SWITCHER,
					'return_value' => 'page',
					'default'      => '',
				)
			);
		}
		$this->add_control(
			'abmm_where_to_edit',
			array(
				'type'            => Controls_Manager::RAW_HTML,
				'raw'             => sprintf(
					/* translators: %s: link to the menu editor. */
					esc_html__( 'Links, categories and icons are edited in %s. The Style tab here sets fonts, colours and the dropdown height for this placement.', 'ashbi-mega-menu' ),
					'<a href="' . esc_url( admin_url( 'admin.php?page=ashbi-mega-menu' ) ) . '" target="_blank" rel="noopener">' . esc_html__( 'Ashbi Mega Menu', 'ashbi-mega-menu' ) . '</a>'
				),
				'content_classes' => 'elementor-panel-alert elementor-panel-alert-info',
			)
		);
		$this->end_controls_section();

		$this->text_style_section( 'top', __( 'Menu bar', 'ashbi-mega-menu' ), array( 'nav__list > .{p}-nav__item > .{p}-nav__link' ), true );
		$this->text_style_section( 'cat', __( 'Category titles', 'ashbi-mega-menu' ), array( 'mega__cat-title', 'mega__section-title' ), false );
		$this->text_style_section( 'link', __( 'Links', 'ashbi-mega-menu' ), array( 'mega__col-label', 'mega__grid-label' ), true );
		$this->text_style_section( 'desc', __( 'Descriptions', 'ashbi-mega-menu' ), array( 'mega__cat-desc', 'mega__col-description', 'mega__grid-description' ), false );

		// Family look and theme for this widget only; empty uses the menu's own setting.
		$this->start_controls_section( 'abmm_look_section', array( 'label' => __( 'Look', 'ashbi-mega-menu' ), 'tab' => Controls_Manager::TAB_STYLE ) );
		$this->add_control(
			'abmm_look',
			array(
				'label'   => __( 'Look', 'ashbi-mega-menu' ),
				'type'    => Controls_Manager::SELECT,
				'tab'     => Controls_Manager::TAB_STYLE,
				'options' => array( '' => __( "Use menu's setting", 'ashbi-mega-menu' ) ) + array_map(
					static function ( $look ) {
						return $look['label'];
					},
					abmmk_kit_looks()
				),
				'default' => '',
			)
		);
		$this->add_control(
			'abmm_theme',
			array(
				'label'   => __( 'Theme', 'ashbi-mega-menu' ),
				'type'    => Controls_Manager::SELECT,
				'tab'     => Controls_Manager::TAB_STYLE,
				'options' => array(
					''      => __( "Use menu's setting", 'ashbi-mega-menu' ),
					'light' => __( 'Light', 'ashbi-mega-menu' ),
					'dark'  => __( 'Dark', 'ashbi-mega-menu' ),
					'auto'  => __( 'Auto (match the visitor)', 'ashbi-mega-menu' ),
				),
				'default' => '',
			)
		);
		// Corners for this widget only; empty uses the menu's own setting (kit list, minus its "Look default").
		$abmm_corners = abmmk_kit_corners();
		unset( $abmm_corners[''] );
		$this->add_control(
			'abmm_corners',
			array(
				'label'   => __( 'Corners', 'ashbi-mega-menu' ),
				'type'    => Controls_Manager::SELECT,
				'tab'     => Controls_Manager::TAB_STYLE,
				'options' => array( '' => __( "Use menu's setting", 'ashbi-mega-menu' ) ) + $abmm_corners,
				'default' => '',
			)
		);
		// Shadow and font for this widget only, from the kit lists.
		foreach (
			array(
				'shadows' => array( 'abmm_shadow', __( 'Shadow', 'ashbi-mega-menu' ) ),
				'fonts'   => array( 'abmm_font', __( 'Font', 'ashbi-mega-menu' ) ),
			) as $kind => $control
		) {
			$this->add_control(
				$control[0],
				array(
					'label'   => $control[1],
					'type'    => Controls_Manager::SELECT,
					'tab'     => Controls_Manager::TAB_STYLE,
					'options' => array_column( abmmk_kit_placement_options( $kind, __( "Use menu's setting", 'ashbi-mega-menu' ) ), 1, 0 ),
					'default' => '',
				)
			);
		}
		$this->end_controls_section();

		$this->start_controls_section( 'abmm_dropdown', array( 'label' => __( 'Dropdown', 'ashbi-mega-menu' ), 'tab' => Controls_Manager::TAB_STYLE ) );
		$this->add_control(
			'panel_background',
			array(
				'label'     => __( 'Background', 'ashbi-mega-menu' ),
				'type'      => Controls_Manager::COLOR,
				// The menu sets its colours on the header element; a value set on
				// the dropdown is inherited by everything inside it.
				'selectors' => array( '{{WRAPPER}} .abmm-mega, {{WRAPPER}} .emm-mega' => '--abmm-panel-bg: {{VALUE}}; --emm-panel-bg: {{VALUE}};' ),
			)
		);
		$this->add_control(
			'panel_height_mode',
			array(
				'label'   => __( 'Height (desktop)', 'ashbi-mega-menu' ),
				'type'    => Controls_Manager::SELECT,
				'options' => array(
					''      => __( 'Menu setting', 'ashbi-mega-menu' ),
					'auto'  => __( 'Grow to fit all links', 'ashbi-mega-menu' ),
					'max'   => __( 'Up to a height, then scroll', 'ashbi-mega-menu' ),
					'fixed' => __( 'Always the same height', 'ashbi-mega-menu' ),
				),
				'default' => '',
			)
		);
		$this->add_control(
			'panel_height',
			array(
				'label'     => __( 'Height (px)', 'ashbi-mega-menu' ),
				'type'      => Controls_Manager::NUMBER,
				'min'       => 200,
				'max'       => 1200,
				'default'   => 520,
				'condition' => array( 'panel_height_mode' => array( 'max', 'fixed' ) ),
			)
		);
		$this->end_controls_section();
	}

	/**
	 * Typography and colours for one part of the menu, in both looks.
	 *
	 * @param string   $key   Control prefix.
	 * @param string   $label Section label.
	 * @param string[] $parts Class suffixes.
	 * @param bool     $hover Add a hover colour.
	 */
	private function text_style_section( $key, $label, $parts, $hover ) {
		$this->start_controls_section( 'abmm_' . $key . '_style', array( 'label' => $label, 'tab' => Controls_Manager::TAB_STYLE ) );
		$this->add_group_control(
			Group_Control_Typography::get_type(),
			array(
				'name'     => $key . '_typography',
				'selector' => ABMM_Elementor::selector( $parts ),
			)
		);
		$this->add_control(
			$key . '_color',
			array(
				'label'     => __( 'Colour', 'ashbi-mega-menu' ),
				'type'      => Controls_Manager::COLOR,
				'selectors' => array( ABMM_Elementor::selector( $parts ) => 'color: {{VALUE}};' ),
			)
		);
		if ( $hover ) {
			// Hover, keyboard focus and (for the menu bar) the item whose dropdown is open.
			$selector = 'top' === $key
				? ABMM_Elementor::selector( array( 'nav__list > .{p}-nav__item > .{p}-nav__link:hover', 'nav__list > .{p}-nav__item > .{p}-nav__link:focus-visible', 'nav__list > .{p}-nav__item.is-open > .{p}-nav__link' ) )
				: ABMM_Elementor::selector( array( 'mega__col-link:hover .{p}-mega__col-label', 'mega__col-link:focus-visible .{p}-mega__col-label', 'mega__grid-link:hover .{p}-mega__grid-label', 'mega__grid-link:focus-visible .{p}-mega__grid-label' ) );
			$this->add_control(
				$key . '_hover_color',
				array(
					'label'     => __( 'Hover colour', 'ashbi-mega-menu' ),
					'type'      => Controls_Manager::COLOR,
					'selectors' => array( $selector => 'color: {{VALUE}};' ),
				)
			);
		}
		$this->end_controls_section();
	}

	protected function render() {
		$settings = $this->get_settings_for_display();
		$menu_id  = is_scalar( $settings['menu_id'] ?? null ) ? (string) $settings['menu_id'] : '';
		if ( '' === $menu_id || ! ABMM_Data::instance()->get( $menu_id ) ) {
			if ( class_exists( '\Elementor\Plugin' ) && \Elementor\Plugin::$instance->editor->is_edit_mode() ) {
				echo '<p>' . esc_html__( 'Choose a menu in the widget settings.', 'ashbi-mega-menu' ) . '</p>';
			}
			return;
		}
		$context = function_exists( 'abmm_contextual_navigation_enabled' ) && abmm_contextual_navigation_enabled() && 'page' === ( $settings['context'] ?? '' ) ? 'page' : '';

		// The dropdown height uses the same rules as the menu's Design tab,
		// scoped to this widget only.
		$style = ABMM_Style::sanitize(
			array(
				'panel_height_mode' => $settings['panel_height_mode'] ?? '',
				'panel_height'      => $settings['panel_height'] ?? '',
			)
		);
		if ( $style ) {
			$css = '';
			foreach ( array( 'abmm', 'emm' ) as $prefix ) {
				$css .= ABMM_Style::css( $style, '.elementor-element-' . sanitize_html_class( $this->get_id() ) . ' .' . str_repeat( $prefix . '-header.', 3 ) . $prefix . '-header', $prefix );
			}
			echo '<style>' . wp_strip_all_tags( $css ) . '</style>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS built from sanitized numbers and fixed selectors.
		}
		$overrides = array( 'context' => $context );
		foreach ( array( 'look' => 'abmm_look', 'theme' => 'abmm_theme', 'corners' => 'abmm_corners', 'shadow' => 'abmm_shadow', 'font' => 'abmm_font' ) as $arg => $control ) {
			$overrides[ $arg ] = is_scalar( $settings[ $control ] ?? '' ) ? sanitize_key( (string) ( $settings[ $control ] ?? '' ) ) : '';
		}
		echo ABMM_Frontend::instance()->render( $menu_id, $overrides ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by the renderer.
	}
}
